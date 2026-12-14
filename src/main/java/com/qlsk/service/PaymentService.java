package com.qlsk.service;

import com.qlsk.dto.PaymentDtos.*;
import com.qlsk.dto.RegistrationDtos.TicketDto;
import com.qlsk.entity.*;
import com.qlsk.repository.*;
import com.qlsk.util.VnPayUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PaymentService {

    private static final Pattern ORDER_CODE_PATTERN = Pattern.compile("QLSK[A-Z0-9]{6,32}");
    private static final DateTimeFormatter VNPAY_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final TicketOrderRepository ticketOrderRepository;
    private final RegistrationRepository registrationRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;
    private final SeatRepository seatRepository;
    private final VenueSectionRepository venueSectionRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final SeatMapService seatMapService;
    private final RegistrationService registrationService;

    @Value("${app.payment.hold-ttl-seconds:600}")
    private long holdTtlSeconds;

    @Value("${app.payment.sandbox-enabled:true}")
    private boolean sandboxEnabled;

    @Value("${app.sepay.bank-code:MB}")
    private String sepayBankCode;

    @Value("${app.sepay.account-number:090123456789}")
    private String sepayAccountNumber;

    @Value("${app.sepay.account-name:QLSK EVENTHUB PRO}")
    private String sepayAccountName;

    @Value("${app.sepay.webhook-api-key:qlsk_sepay_secret_2026}")
    private String sepayWebhookApiKey;

    @Value("${app.vnpay.tmn-code:DEMOVNPAY}")
    private String vnpayTmnCode;

    @Value("${app.vnpay.hash-secret:QLSKVNPAYSANDBOXSECRETKEY2026ABC}")
    private String vnpayHashSecret;

    @Value("${app.vnpay.pay-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
    private String vnpayPayUrl;

    @Value("${app.vnpay.return-url:http://localhost:8080/payment-result.html}")
    private String vnpayReturnUrl;

    @Transactional
    public OrderResponseDto checkoutOrder(Long userId, CheckoutOrderRequest req, String clientIp) {
        Event event = eventRepository.findByIdForUpdate(req.getEventId())
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Người dùng không tồn tại"));

        if (user.getRole() != null && ("ROLE_ADMIN".equalsIgnoreCase(user.getRole().getName())
                || "ROLE_ORGANIZER".equalsIgnoreCase(user.getRole().getName()))) {
            throw new RuntimeException("Tài khoản Quản trị viên hoặc Ban tổ chức không tham gia đặt vé");
        }
        if (event.getStatus() != EventStatus.OPEN_FOR_REGISTRATION) {
            throw new RuntimeException("Sự kiện hiện không mở đăng ký (Trạng thái: " + event.getStatus() + ")");
        }

        List<Long> seatIds = req.getSeatIds() != null
                ? req.getSeatIds().stream().filter(Objects::nonNull).distinct().collect(Collectors.toList())
                : Collections.emptyList();
        List<StandingItemRequest> standingItems = req.getStandingItems() != null ? req.getStandingItems() : Collections.emptyList();
        List<TierItemRequest> tierItems = req.getTierItems() != null ? req.getTierItems() : Collections.emptyList();

        int totalRequestedQty = seatIds.size()
                + standingItems.stream().mapToInt(i -> i.getQuantity() != null ? i.getQuantity() : 0).sum()
                + tierItems.stream().mapToInt(i -> i.getQuantity() != null ? i.getQuantity() : 0).sum();

        if (totalRequestedQty <= 0) {
            throw new RuntimeException("Vui lòng chọn ít nhất một ghế ngồi hoặc hạng vé");
        }

        LocalDateTime now = LocalDateTime.now();
        int maxPerUser = seatMapService.resolveMaxTicketsPerUser(event);
        long activeUserTickets = registrationRepository.countActiveByEventIdAndUserId(event.getId(), userId, now);
        if (activeUserTickets + totalRequestedQty > maxPerUser) {
            throw new RuntimeException("Bạn chỉ được đặt tối đa " + maxPerUser + " vé cho sự kiện này (hiện đã có " + activeUserTickets + " vé)");
        }

        long activeEventTickets = registrationRepository.countActiveByEventId(event.getId(), now);
        if (activeEventTickets + totalRequestedQty > event.getMaxAttendees()) {
            throw new RuntimeException("Số lượng vé vượt quá sức chứa còn lại của sự kiện");
        }

        // Validate and lock seated selections
        List<Seat> lockedSeats = Collections.emptyList();
        if (!seatIds.isEmpty()) {
            lockedSeats = seatRepository.findAllByIdInForUpdate(seatIds);
            if (lockedSeats.size() != seatIds.size()) {
                throw new RuntimeException("Một số ghế được chọn không tồn tại");
            }
            for (Seat s : lockedSeats) {
                if (!s.getEvent().getId().equals(event.getId())) {
                    throw new RuntimeException("Ghế " + s.getSeatCode() + " không thuộc sự kiện này");
                }
                SeatStatus eff = seatMapService.resolveEffectiveSeatStatus(s, now);
                if (eff == SeatStatus.BOOKED || eff == SeatStatus.BLOCKED) {
                    throw new RuntimeException("Ghế " + s.getSeatCode() + " không khả dụng");
                }
                if (eff == SeatStatus.HELD && !userId.equals(s.getHeldByUserId())) {
                    throw new RuntimeException("Ghế " + s.getSeatCode() + " đang được người khác giữ chỗ");
                }
            }
        }

        // Validate standing zones
        Map<Long, VenueSection> lockedSections = new LinkedHashMap<>();
        for (StandingItemRequest si : standingItems) {
            if (si.getQuantity() == null || si.getQuantity() <= 0) {
                throw new RuntimeException("Số lượng vé khu đứng phải lớn hơn 0");
            }
            VenueSection sec = lockedSections.computeIfAbsent(si.getSectionId(),
                    id -> venueSectionRepository.findByIdForUpdate(id)
                            .orElseThrow(() -> new RuntimeException("Khu vực không tồn tại")));
            if (!sec.getEvent().getId().equals(event.getId()) || sec.getSectionType() != SectionType.STANDING) {
                throw new RuntimeException("Khu vực " + sec.getName() + " không phải khu vực đứng bán theo số lượng");
            }
            int remainingSec = Math.max(0, (sec.getCapacity() != null ? sec.getCapacity() : 0) - (sec.getSoldCount() != null ? sec.getSoldCount() : 0));
            if (si.getQuantity() > remainingSec) {
                throw new RuntimeException("Khu vực " + sec.getName() + " chỉ còn " + remainingSec + " chỗ");
            }
        }

        // Aggregate per-tier counts and validate sale windows, min/max per order & quota
        Map<Long, Integer> tierCounts = new LinkedHashMap<>();
        Map<Long, TicketType> lockedTiers = new LinkedHashMap<>();

        for (Seat s : lockedSeats) {
            if (s.getTicketType() != null) {
                Long tid = s.getTicketType().getId();
                lockedTiers.computeIfAbsent(tid, id -> ticketTypeRepository.findByIdForUpdate(id).orElse(s.getTicketType()));
                tierCounts.merge(tid, 1, Integer::sum);
            }
        }
        for (StandingItemRequest si : standingItems) {
            VenueSection sec = lockedSections.get(si.getSectionId());
            Long tid = si.getTicketTypeId() != null ? si.getTicketTypeId()
                    : (sec.getTicketType() != null ? sec.getTicketType().getId() : null);
            if (tid != null) {
                lockedTiers.computeIfAbsent(tid, id -> ticketTypeRepository.findByIdForUpdate(id)
                        .orElseThrow(() -> new RuntimeException("Hạng vé không tồn tại")));
                tierCounts.merge(tid, si.getQuantity(), Integer::sum);
            }
        }
        for (TierItemRequest ti : tierItems) {
            if (Boolean.TRUE.equals(event.getHasSeatMap())) {
                throw new RuntimeException("Sự kiện có sơ đồ chỗ ngồi vui lòng chọn trực tiếp trên sơ đồ");
            }
            TicketType tt = lockedTiers.computeIfAbsent(ti.getTicketTypeId(), id -> ticketTypeRepository.findByIdForUpdate(id)
                    .orElseThrow(() -> new RuntimeException("Hạng vé không tồn tại")));
            if (!tt.getEvent().getId().equals(event.getId())) {
                throw new RuntimeException("Hạng vé không thuộc sự kiện này");
            }
            tierCounts.merge(tt.getId(), ti.getQuantity(), Integer::sum);
        }

        for (Map.Entry<Long, Integer> entry : tierCounts.entrySet()) {
            TicketType tt = lockedTiers.get(entry.getKey());
            int qty = entry.getValue();
            if (!Boolean.TRUE.equals(tt.getIsActive())) {
                throw new RuntimeException("Hạng vé " + tt.getName() + " hiện đang tạm đóng");
            }
            if (tt.getSaleStartTime() != null && now.isBefore(tt.getSaleStartTime())) {
                throw new RuntimeException("Hạng vé " + tt.getName() + " chưa tới giờ mở bán");
            }
            if (tt.getSaleEndTime() != null && now.isAfter(tt.getSaleEndTime())) {
                throw new RuntimeException("Hạng vé " + tt.getName() + " đã hết thời gian mở bán");
            }
            int minQ = tt.getMinQtyPerOrder() != null ? tt.getMinQtyPerOrder() : 1;
            int maxQ = tt.getMaxQtyPerOrder() != null ? tt.getMaxQtyPerOrder() : 6;
            if (qty < minQ || qty > maxQ) {
                throw new RuntimeException("Hạng vé " + tt.getName() + " chỉ cho phép đặt từ " + minQ + " đến " + maxQ + " vé mỗi lần");
            }
            int remainingTier = Math.max(0, (tt.getQuota() != null ? tt.getQuota() : 0) - (tt.getSoldCount() != null ? tt.getSoldCount() : 0));
            if (qty > remainingTier) {
                throw new RuntimeException("Hạng vé " + tt.getName() + " chỉ còn " + remainingTier + " vé");
            }
        }

        // Compute total amount
        BigDecimal totalAmount = BigDecimal.ZERO;
        for (Seat s : lockedSeats) {
            if (s.getTicketType() != null && s.getTicketType().getPrice() != null) {
                totalAmount = totalAmount.add(lockedTiers.get(s.getTicketType().getId()).getPrice());
            }
        }
        for (StandingItemRequest si : standingItems) {
            VenueSection sec = lockedSections.get(si.getSectionId());
            Long tid = si.getTicketTypeId() != null ? si.getTicketTypeId() : (sec.getTicketType() != null ? sec.getTicketType().getId() : null);
            if (tid != null) {
                BigDecimal p = lockedTiers.get(tid).getPrice();
                totalAmount = totalAmount.add(p.multiply(BigDecimal.valueOf(si.getQuantity())));
            }
        }
        for (TierItemRequest ti : tierItems) {
            BigDecimal p = lockedTiers.get(ti.getTicketTypeId()).getPrice();
            totalAmount = totalAmount.add(p.multiply(BigDecimal.valueOf(ti.getQuantity())));
        }

        boolean isFreeOrder = totalAmount.compareTo(BigDecimal.ZERO) <= 0;
        PaymentMethod method = isFreeOrder ? PaymentMethod.FREE
                : (req.getPaymentMethod() != null && req.getPaymentMethod() != PaymentMethod.FREE ? req.getPaymentMethod() : PaymentMethod.SEPAY);
        PaymentStatus initialPayStatus = isFreeOrder ? PaymentStatus.PAID : PaymentStatus.PENDING;
        RegistrationStatus initialRegStatus = isFreeOrder ? RegistrationStatus.CONFIRMED : RegistrationStatus.PENDING_PAYMENT;

        String orderCode = generateOrderCode();
        LocalDateTime expiresAt = isFreeOrder ? null : now.plusSeconds(Math.max(120, holdTtlSeconds));

        TicketOrder order = ticketOrderRepository.save(TicketOrder.builder()
                .orderCode(orderCode)
                .event(event)
                .user(user)
                .totalAmount(totalAmount)
                .totalQuantity(totalRequestedQty)
                .paymentMethod(method)
                .paymentStatus(initialPayStatus)
                .expiresAt(expiresAt)
                .paidAt(isFreeOrder ? now : null)
                .build());

        List<Registration> createdRegs = new ArrayList<>();

        for (Seat s : lockedSeats) {
            TicketType tt = s.getTicketType() != null ? lockedTiers.get(s.getTicketType().getId()) : null;
            BigDecimal unitPrice = tt != null && tt.getPrice() != null ? tt.getPrice() : BigDecimal.ZERO;
            if (isFreeOrder) {
                s.setIsBooked(true);
                s.setStatus(SeatStatus.BOOKED);
                s.setHeldByUserId(null);
                s.setHoldOrderCode(null);
                s.setHoldExpiresAt(null);
            } else {
                s.setIsBooked(false);
                s.setStatus(SeatStatus.HELD);
                s.setHeldByUserId(userId);
                s.setHoldOrderCode(orderCode);
                s.setHoldExpiresAt(expiresAt);
            }
            seatRepository.save(s);

            createdRegs.add(Registration.builder()
                    .registrationCode(generateRegCode(event.getId()))
                    .event(event)
                    .user(user)
                    .seat(s)
                    .ticketType(tt)
                    .section(s.getSection())
                    .order(order)
                    .unitPrice(unitPrice)
                    .qrCodeToken(generateQrToken(event.getId()))
                    .status(initialRegStatus)
                    .build());
        }

        for (StandingItemRequest si : standingItems) {
            VenueSection sec = lockedSections.get(si.getSectionId());
            Long tid = si.getTicketTypeId() != null ? si.getTicketTypeId() : (sec.getTicketType() != null ? sec.getTicketType().getId() : null);
            TicketType tt = tid != null ? lockedTiers.get(tid) : null;
            BigDecimal unitPrice = tt != null && tt.getPrice() != null ? tt.getPrice() : BigDecimal.ZERO;

            sec.setSoldCount((sec.getSoldCount() != null ? sec.getSoldCount() : 0) + si.getQuantity());
            venueSectionRepository.save(sec);

            for (int i = 0; i < si.getQuantity(); i++) {
                createdRegs.add(Registration.builder()
                        .registrationCode(generateRegCode(event.getId()))
                        .event(event)
                        .user(user)
                        .seat(null)
                        .ticketType(tt)
                        .section(sec)
                        .order(order)
                        .unitPrice(unitPrice)
                        .qrCodeToken(generateQrToken(event.getId()))
                        .status(initialRegStatus)
                        .build());
            }
        }

        for (TierItemRequest ti : tierItems) {
            TicketType tt = lockedTiers.get(ti.getTicketTypeId());
            BigDecimal unitPrice = tt.getPrice() != null ? tt.getPrice() : BigDecimal.ZERO;
            for (int i = 0; i < ti.getQuantity(); i++) {
                createdRegs.add(Registration.builder()
                        .registrationCode(generateRegCode(event.getId()))
                        .event(event)
                        .user(user)
                        .seat(null)
                        .ticketType(tt)
                        .section(null)
                        .order(order)
                        .unitPrice(unitPrice)
                        .qrCodeToken(generateQrToken(event.getId()))
                        .status(initialRegStatus)
                        .build());
            }
        }

        for (Map.Entry<Long, Integer> entry : tierCounts.entrySet()) {
            TicketType tt = lockedTiers.get(entry.getKey());
            tt.setSoldCount((tt.getSoldCount() != null ? tt.getSoldCount() : 0) + entry.getValue());
            ticketTypeRepository.save(tt);
        }

        List<Registration> savedRegs = registrationRepository.saveAll(createdRegs);

        event.setHasRegistrationHistory(true);
        if (activeEventTickets + totalRequestedQty >= event.getMaxAttendees()) {
            event.setStatus(EventStatus.FULL);
        }
        eventRepository.save(event);

        return toOrderDto(order, savedRegs, clientIp);
    }

    @Transactional
    public Map<String, Object> handleSePayWebhook(String authHeader, SePayWebhookPayload payload) {
        if (sepayWebhookApiKey != null && !sepayWebhookApiKey.isBlank()) {
            String expected = "Apikey " + sepayWebhookApiKey;
            if (authHeader == null || !authHeader.trim().equals(expected)) {
                throw new AccessDeniedException("Unauthorized SePay webhook API key");
            }
        }
        if (payload == null) {
            throw new RuntimeException("Payload SePay trống");
        }
        if (!"in".equalsIgnoreCase(payload.getTransferType())) {
            return Map.of("success", true, "ignored", true, "reason", "Not an incoming transfer");
        }

        String orderCode = extractOrderCode(payload.getCode(), payload.getContent(), payload.getDescription());
        if (orderCode == null) {
            return Map.of("success", true, "ignored", true, "reason", "Order code not found in transfer content");
        }

        TicketOrder order = ticketOrderRepository.findByOrderCodeForUpdate(orderCode)
                .orElse(null);
        if (order == null) {
            return Map.of("success", true, "ignored", true, "reason", "Order not found: " + orderCode);
        }

        if (payload.getTransferAmount() == null || payload.getTransferAmount().compareTo(order.getTotalAmount()) < 0) {
            return Map.of("success", false, "message", "Số tiền chuyển khoản chưa đủ");
        }

        finalizePaidOrder(order,
                payload.getId() != null ? String.valueOf(payload.getId()) : "SEPAY",
                payload.getReferenceCode());

        return Map.of("success", true, "orderCode", orderCode, "status", "PAID");
    }

    @Transactional
    public OrderResponseDto handleVnPayCallback(Map<String, String> params) {
        if (!VnPayUtil.verifySignature(params, vnpayHashSecret)) {
            throw new RuntimeException("Chữ ký bảo mật VNPay không hợp lệ (Invalid SecureHash)");
        }

        String orderCode = params.get("vnp_TxnRef");
        if (orderCode == null || orderCode.isBlank()) {
            throw new RuntimeException("Thiếu mã đơn hàng vnp_TxnRef");
        }

        TicketOrder order = ticketOrderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng: " + orderCode));

        long expectedAmount100 = order.getTotalAmount().multiply(BigDecimal.valueOf(100)).longValue();
        long receivedAmount100 = Long.parseLong(params.getOrDefault("vnp_Amount", "0"));
        if (receivedAmount100 != expectedAmount100) {
            throw new RuntimeException("Số tiền VNPay không khớp với giá trị đơn hàng");
        }

        String responseCode = params.getOrDefault("vnp_ResponseCode", "");
        String txStatus = params.getOrDefault("vnp_TransactionStatus", responseCode);

        if ("00".equals(responseCode) && "00".equals(txStatus)) {
            finalizePaidOrder(order, params.get("vnp_TransactionNo"), params.get("vnp_BankTranNo"));
        } else if (order.getPaymentStatus() == PaymentStatus.PENDING) {
            cancelOrExpirePendingOrder(order, PaymentStatus.FAILED);
        }

        List<Registration> regs = registrationRepository.findByOrderId(order.getId());
        return toOrderDto(order, regs, "127.0.0.1");
    }

    public Map<String, String> buildVnPaySandboxSignedCallback(VnPaySandboxSignRequest req) {
        if (!sandboxEnabled) {
            throw new AccessDeniedException("Sandbox mode is disabled");
        }
        String respCode = (req.getResponseCode() != null && !req.getResponseCode().isBlank()) ? req.getResponseCode() : "00";
        Map<String, String> params = new LinkedHashMap<>();
        params.put("vnp_TmnCode", vnpayTmnCode);
        params.put("vnp_Amount", String.valueOf(req.getAmount() * 100L));
        params.put("vnp_BankCode", "NCB");
        params.put("vnp_BankTranNo", "VNP" + System.currentTimeMillis());
        params.put("vnp_CardType", "ATM");
        params.put("vnp_OrderInfo", "Thanh toan ve QLSK " + req.getOrderCode());
        params.put("vnp_PayDate", LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(VNPAY_FMT));
        params.put("vnp_ResponseCode", respCode);
        params.put("vnp_TransactionNo", String.valueOf(10000000L + (System.currentTimeMillis() % 89999999L)));
        params.put("vnp_TransactionStatus", respCode);
        params.put("vnp_TxnRef", req.getOrderCode());

        String signedUrl = VnPayUtil.buildPaymentUrl(vnpayReturnUrl, params, vnpayHashSecret);
        return Map.of("redirectUrl", signedUrl);
    }

    @Transactional
    public OrderResponseDto confirmSandboxPayment(String orderCode, Long actorId) {
        if (!sandboxEnabled) {
            throw new AccessDeniedException("Chức năng mô phỏng sandbox đã bị tắt");
        }
        TicketOrder order = ticketOrderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng: " + orderCode));
        assertOrderAccess(order, actorId);
        if (order.getPaymentStatus() == PaymentStatus.EXPIRED || order.getPaymentStatus() == PaymentStatus.CANCELLED) {
            throw new RuntimeException("Đơn hàng đã hết hạn hoặc bị hủy");
        }
        finalizePaidOrder(order, "SANDBOX-" + System.currentTimeMillis(), "DEV-TEST");
        return toOrderDto(order, registrationRepository.findByOrderId(order.getId()), "127.0.0.1");
    }

    @Transactional
    public OrderResponseDto cancelPendingOrder(String orderCode, Long actorId) {
        TicketOrder order = ticketOrderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng"));
        assertOrderAccess(order, actorId);
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            throw new RuntimeException("Đơn hàng đã thanh toán không thể hủy tại đây");
        }
        if (order.getPaymentStatus() == PaymentStatus.PENDING) {
            cancelOrExpirePendingOrder(order, PaymentStatus.CANCELLED);
        }
        return toOrderDto(order, registrationRepository.findByOrderId(order.getId()), "127.0.0.1");
    }

    @Transactional(readOnly = true)
    public OrderResponseDto getOrderDetail(String orderCode, Long actorId) {
        TicketOrder order = ticketOrderRepository.findByOrderCode(orderCode)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng"));
        assertOrderAccess(order, actorId);
        return toOrderDto(order, registrationRepository.findByOrderId(order.getId()), "127.0.0.1");
    }

    @Scheduled(fixedRate = 30000)
    @Transactional
    public void expirePendingOrdersScheduled() {
        List<TicketOrder> overdue = ticketOrderRepository.findByPaymentStatusAndExpiresAtBefore(
                PaymentStatus.PENDING, LocalDateTime.now());
        for (TicketOrder order : overdue) {
            cancelOrExpirePendingOrder(order, PaymentStatus.EXPIRED);
        }
    }

    private void finalizePaidOrder(TicketOrder order, String gatewayTxId, String bankRef) {
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            return; // Idempotent
        }
        if (order.getPaymentStatus() == PaymentStatus.EXPIRED || order.getPaymentStatus() == PaymentStatus.CANCELLED) {
            throw new RuntimeException("Đơn hàng đã quá hạn thanh toán hoặc đã bị hủy");
        }

        order.setPaymentStatus(PaymentStatus.PAID);
        order.setGatewayTransactionId(gatewayTxId);
        order.setBankReferenceCode(bankRef);
        order.setPaidAt(LocalDateTime.now());
        ticketOrderRepository.save(order);

        List<Registration> regs = registrationRepository.findByOrderId(order.getId());
        for (Registration reg : regs) {
            if (reg.getStatus() == RegistrationStatus.PENDING_PAYMENT) {
                reg.setStatus(RegistrationStatus.CONFIRMED);
                registrationRepository.save(reg);
            }
            if (reg.getSeat() != null) {
                Seat seat = seatRepository.findByIdForUpdate(reg.getSeat().getId()).orElse(reg.getSeat());
                seat.setIsBooked(true);
                seat.setStatus(SeatStatus.BOOKED);
                seat.setHeldByUserId(null);
                seat.setHoldOrderCode(null);
                seat.setHoldExpiresAt(null);
                seatRepository.save(seat);
            }
        }
    }

    private void cancelOrExpirePendingOrder(TicketOrder order, PaymentStatus targetStatus) {
        order.setPaymentStatus(targetStatus);
        ticketOrderRepository.save(order);

        RegistrationStatus regTarget = targetStatus == PaymentStatus.EXPIRED ? RegistrationStatus.EXPIRED : RegistrationStatus.CANCELLED;
        List<Registration> regs = registrationRepository.findByOrderId(order.getId());
        for (Registration reg : regs) {
            if (reg.getStatus() == RegistrationStatus.PENDING_PAYMENT) {
                if (reg.getSeat() != null) {
                    Seat seat = seatRepository.findByIdForUpdate(reg.getSeat().getId()).orElse(reg.getSeat());
                    seat.setIsBooked(false);
                    seat.setStatus(SeatStatus.AVAILABLE);
                    seat.setHeldByUserId(null);
                    seat.setHoldOrderCode(null);
                    seat.setHoldExpiresAt(null);
                    seatRepository.save(seat);
                }
                if (reg.getTicketType() != null) {
                    ticketTypeRepository.findByIdForUpdate(reg.getTicketType().getId()).ifPresent(tt -> {
                        tt.setSoldCount(Math.max(0, (tt.getSoldCount() != null ? tt.getSoldCount() : 0) - 1));
                        ticketTypeRepository.save(tt);
                    });
                }
                if (reg.getSeat() == null && reg.getSection() != null) {
                    venueSectionRepository.findByIdForUpdate(reg.getSection().getId()).ifPresent(sec -> {
                        sec.setSoldCount(Math.max(0, (sec.getSoldCount() != null ? sec.getSoldCount() : 0) - 1));
                        venueSectionRepository.save(sec);
                    });
                }
                reg.setStatus(regTarget);
                if (regTarget == RegistrationStatus.CANCELLED) {
                    reg.setCancelledAt(LocalDateTime.now());
                }
                registrationRepository.save(reg);
            }
        }

        Event event = order.getEvent();
        if (event.getStatus() == EventStatus.FULL) {
            long activeCount = registrationRepository.countActiveByEventId(event.getId(), LocalDateTime.now());
            if (activeCount < event.getMaxAttendees()) {
                event.setStatus(EventStatus.OPEN_FOR_REGISTRATION);
                eventRepository.save(event);
            }
        }
    }

    private void assertOrderAccess(TicketOrder order, Long actorId) {
        if (actorId == null) throw new AccessDeniedException("Chưa đăng nhập");
        if (order.getUser().getId().equals(actorId)) return;
        User actor = userRepository.findById(actorId).orElseThrow(() -> new AccessDeniedException("Không tìm thấy người dùng"));
        boolean isAdmin = actor.getRole() != null && "ROLE_ADMIN".equals(actor.getRole().getName());
        boolean isOrg = order.getEvent().getOrganizer() != null && order.getEvent().getOrganizer().getId().equals(actorId);
        if (!isAdmin && !isOrg) {
            throw new AccessDeniedException("Bạn không có quyền truy cập đơn hàng này");
        }
    }

    private String extractOrderCode(String... candidates) {
        for (String c : candidates) {
            if (c == null || c.isBlank()) continue;
            Matcher m = ORDER_CODE_PATTERN.matcher(c.toUpperCase(Locale.ROOT));
            if (m.find()) {
                return m.group();
            }
        }
        return null;
    }

    private String generateOrderCode() {
        String ts = Long.toString(System.currentTimeMillis(), 36).toUpperCase(Locale.ROOT);
        String rnd = UUID.randomUUID().toString().replace("-", "").substring(0, 5).toUpperCase(Locale.ROOT);
        return "QLSK" + ts + rnd;
    }

    private String generateRegCode(Long eventId) {
        return "REG-" + eventId + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private String generateQrToken(Long eventId) {
        return "QLSK-EVT" + eventId + "-TKT" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    }

    private OrderResponseDto toOrderDto(TicketOrder order, List<Registration> regs, String clientIp) {
        LocalDateTime now = LocalDateTime.now();
        long remainingSeconds = (order.getExpiresAt() != null && order.getPaymentStatus() == PaymentStatus.PENDING)
                ? Math.max(0, Duration.between(now, order.getExpiresAt()).getSeconds())
                : 0;

        String sepayQrUrl = null;
        if (order.getPaymentMethod() == PaymentMethod.SEPAY) {
            sepayQrUrl = "https://qr.sepay.vn/img?acc=" + URLEncoder.encode(sepayAccountNumber, StandardCharsets.UTF_8)
                    + "&bank=" + URLEncoder.encode(sepayBankCode, StandardCharsets.UTF_8)
                    + "&amount=" + order.getTotalAmount().longValue()
                    + "&des=" + URLEncoder.encode(order.getOrderCode(), StandardCharsets.UTF_8)
                    + "&template=compact";
        }

        String vnpayUrl = null;
        if (order.getPaymentMethod() == PaymentMethod.VNPAY && order.getPaymentStatus() == PaymentStatus.PENDING) {
            LocalDateTime vnNow = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
            Map<String, String> vnpParams = new LinkedHashMap<>();
            vnpParams.put("vnp_Version", "2.1.0");
            vnpParams.put("vnp_Command", "pay");
            vnpParams.put("vnp_TmnCode", vnpayTmnCode);
            vnpParams.put("vnp_Amount", String.valueOf(order.getTotalAmount().multiply(BigDecimal.valueOf(100)).longValue()));
            vnpParams.put("vnp_CurrCode", "VND");
            vnpParams.put("vnp_TxnRef", order.getOrderCode());
            vnpParams.put("vnp_OrderInfo", "Thanh toan ve su kien " + order.getOrderCode());
            vnpParams.put("vnp_OrderType", "other");
            vnpParams.put("vnp_Locale", "vn");
            vnpParams.put("vnp_ReturnUrl", vnpayReturnUrl);
            vnpParams.put("vnp_IpAddr", (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1");
            vnpParams.put("vnp_CreateDate", vnNow.format(VNPAY_FMT));
            vnpParams.put("vnp_ExpireDate", vnNow.plusSeconds(Math.max(120, holdTtlSeconds)).format(VNPAY_FMT));

            String baseUrl = ("DEMOVNPAY".equalsIgnoreCase(vnpayTmnCode) && sandboxEnabled)
                    ? "/payment-vnpay-sandbox.html"
                    : vnpayPayUrl;
            vnpayUrl = VnPayUtil.buildPaymentUrl(baseUrl, vnpParams, vnpayHashSecret);
        }

        List<TicketDto> ticketDtos = regs.stream()
                .map(registrationService::toTicketDto)
                .collect(Collectors.toList());

        return OrderResponseDto.builder()
                .orderId(order.getId())
                .orderCode(order.getOrderCode())
                .eventId(order.getEvent().getId())
                .eventTitle(order.getEvent().getTitle())
                .totalAmount(order.getTotalAmount())
                .totalQuantity(order.getTotalQuantity())
                .paymentMethod(order.getPaymentMethod())
                .paymentStatus(order.getPaymentStatus())
                .expiresAt(order.getExpiresAt())
                .remainingSeconds(remainingSeconds)
                .paidAt(order.getPaidAt())
                .sepayQrUrl(sepayQrUrl)
                .sepayBankCode(sepayBankCode)
                .sepayAccountNumber(sepayAccountNumber)
                .sepayAccountName(sepayAccountName)
                .sepayTransferContent(order.getOrderCode())
                .vnpayPaymentUrl(vnpayUrl)
                .sandboxEnabled(sandboxEnabled)
                .tickets(ticketDtos)
                .build();
    }
}
