package com.qlsk.service;

import com.qlsk.dto.RegistrationDtos.*;
import com.qlsk.entity.*;
import com.qlsk.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RegistrationService {

    private final RegistrationRepository registrationRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;
    private final SeatRepository seatRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final VenueSectionRepository venueSectionRepository;
    private final CheckInRepository checkInRepository;
    private final QrCodeService qrCodeService;
    private final SeatMapService seatMapService;

    @Transactional
    public TicketDto registerEvent(Long userId, RegisterEventRequest request) {
        // Lock before ordinary reads so MySQL's snapshot is created after any earlier registration commits.
        Event event = eventRepository.findByIdForUpdate(request.getEventId())
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Người dùng không tồn tại"));

        if (user.getRole() != null && "ROLE_ADMIN".equalsIgnoreCase(user.getRole().getName())) {
            throw new RuntimeException("Tài khoản Quản trị viên (Admin) không tham gia đăng ký sự kiện!");
        }

        if (event.getStatus() != EventStatus.OPEN_FOR_REGISTRATION) {
            throw new RuntimeException("Sự kiện hiện không mở đăng ký (Trạng thái: " + event.getStatus() + ")");
        }

        LocalDateTime now = LocalDateTime.now();
        int effectiveLimit = seatMapService.resolveMaxTicketsPerUser(event);
        long activeUserTickets = registrationRepository.countActiveByEventIdAndUserId(event.getId(), user.getId(), now);
        if (activeUserTickets + 1 > effectiveLimit) {
            if (effectiveLimit == 1) {
                throw new RuntimeException("Bạn đã đăng ký tham gia sự kiện này rồi!");
            }
            throw new RuntimeException("Bạn đã đạt giới hạn tối đa " + effectiveLimit + " vé cho sự kiện này!");
        }

        // Check max attendees capacity
        long confirmedCount = registrationRepository.countActiveByEventId(event.getId(), now);
        if (confirmedCount >= event.getMaxAttendees()) {
            event.setStatus(EventStatus.FULL);
            eventRepository.save(event);
            throw new RuntimeException("Sự kiện đã đủ số lượng người tham gia!");
        }

        if (Boolean.TRUE.equals(event.getHasSeatMap()) && request.getSeatId() == null) {
            throw new RuntimeException("Sự kiện có sơ đồ chỗ ngồi yêu cầu chọn ghế trước khi đăng ký!");
        }

        // Check and book seat if applicable
        Seat seat = null;
        TicketType ticketType = null;
        VenueSection section = null;
        BigDecimal unitPrice = BigDecimal.ZERO;

        if (request.getSeatId() != null) {
            seat = seatRepository.findByIdForUpdate(request.getSeatId())
                    .orElseThrow(() -> new RuntimeException("Chỗ ngồi không tồn tại"));

            if (!seat.getEvent().getId().equals(event.getId())) {
                throw new RuntimeException("Chỗ ngồi không thuộc sự kiện này");
            }

            SeatStatus effStatus = seatMapService.resolveEffectiveSeatStatus(seat, now);
            if (effStatus == SeatStatus.BOOKED) {
                throw new RuntimeException("Chỗ ngồi " + seat.getSeatCode() + " đã có người chọn");
            }
            if (effStatus == SeatStatus.BLOCKED) {
                throw new RuntimeException("Chỗ ngồi " + seat.getSeatCode() + " hiện đang bị khóa");
            }
            if (effStatus == SeatStatus.HELD && !user.getId().equals(seat.getHeldByUserId())) {
                throw new RuntimeException("Chỗ ngồi " + seat.getSeatCode() + " đang được người khác giữ chỗ");
            }

            ticketType = seat.getTicketType();
            section = seat.getSection();
            if (ticketType != null && ticketType.getPrice() != null && ticketType.getPrice().compareTo(BigDecimal.ZERO) > 0) {
                throw new RuntimeException("Hạng vé có phí vui lòng thanh toán qua SePay hoặc VNPay");
            }
            if (ticketType != null) {
                TicketType lockedTier = ticketTypeRepository.findByIdForUpdate(ticketType.getId()).orElse(ticketType);
                lockedTier.setSoldCount((lockedTier.getSoldCount() != null ? lockedTier.getSoldCount() : 0) + 1);
                ticketTypeRepository.save(lockedTier);
                unitPrice = lockedTier.getPrice();
            }

            seat.setIsBooked(true);
            seat.setStatus(SeatStatus.BOOKED);
            seat.setHeldByUserId(null);
            seat.setHoldOrderCode(null);
            seat.setHoldExpiresAt(null);
            seatRepository.save(seat);
        }

        String regCode = "REG-" + event.getId() + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
        String qrToken = "QLSK-EVT" + event.getId() + "-TKT" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        Registration registration = Registration.builder()
                .registrationCode(regCode)
                .event(event)
                .user(user)
                .seat(seat)
                .ticketType(ticketType)
                .section(section)
                .unitPrice(unitPrice)
                .qrCodeToken(qrToken)
                .status(RegistrationStatus.CONFIRMED)
                .build();

        Registration saved = registrationRepository.save(registration);

        // If capacity reached after this registration, mark as FULL
        if (confirmedCount + 1 >= event.getMaxAttendees()) {
            event.setStatus(EventStatus.FULL);
        }
        event.setHasRegistrationHistory(true);
        eventRepository.save(event);

        return toTicketDto(saved);
    }

    @Transactional
    public void cancelRegistration(Long userId, Long registrationId) {
        Registration reg = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lượt đăng ký"));

        if (!reg.getUser().getId().equals(userId)) {
            throw new RuntimeException("Bạn không có quyền hủy lượt đăng ký này");
        }

        if (reg.getStatus() == RegistrationStatus.CANCELLED) {
            throw new RuntimeException("Lượt đăng ký này đã được hủy trước đó");
        }

        // Check if already checked in
        if (checkInRepository.existsByRegistrationId(reg.getId())) {
            throw new RuntimeException("Vé này đã được check-in, không thể hủy đăng ký");
        }

        // Release seat and counters if booked
        releaseRegistrationResources(reg);

        reg.setStatus(RegistrationStatus.CANCELLED);
        reg.setCancelledAt(LocalDateTime.now());
        registrationRepository.save(reg);

        // If event was FULL, reopen registration
        Event event = reg.getEvent();
        if (event.getStatus() == EventStatus.FULL) {
            event.setStatus(EventStatus.OPEN_FOR_REGISTRATION);
            eventRepository.save(event);
        }
    }

    @Transactional
    public void adminCancelRegistration(Long registrationId) {
        Registration reg = registrationRepository.findById(registrationId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lượt đăng ký"));

        if (reg.getStatus() == RegistrationStatus.CANCELLED) {
            throw new RuntimeException("Lượt đăng ký này đã được hủy trước đó");
        }

        releaseRegistrationResources(reg);

        reg.setStatus(RegistrationStatus.CANCELLED);
        reg.setCancelledAt(LocalDateTime.now());
        registrationRepository.save(reg);

        // If event was FULL, reopen registration
        Event event = reg.getEvent();
        if (event.getStatus() == EventStatus.FULL) {
            event.setStatus(EventStatus.OPEN_FOR_REGISTRATION);
            eventRepository.save(event);
        }
    }

    private void releaseRegistrationResources(Registration reg) {
        if (reg.getSeat() != null) {
            Seat seat = seatRepository.findByIdForUpdate(reg.getSeat().getId()).orElse(reg.getSeat());
            seat.setIsBooked(false);
            seat.setStatus(SeatStatus.AVAILABLE);
            seat.setHeldByUserId(null);
            seat.setHoldOrderCode(null);
            seat.setHoldExpiresAt(null);
            seatRepository.save(seat);
        }
        if (reg.getStatus() == RegistrationStatus.CONFIRMED || reg.getStatus() == RegistrationStatus.PENDING_PAYMENT) {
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
        }
    }

    @Transactional(readOnly = true)
    public List<TicketDto> getUserTickets(Long userId) {
        return registrationRepository.findByUserIdOrderByRegisteredAtDesc(userId).stream()
                .filter(reg -> reg.getStatus() != RegistrationStatus.EXPIRED)
                .map(this::toTicketDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<TicketDto> getOrganizerEventRegistrations(Long organizerId, Long eventId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));

        if (event.getOrganizer() == null || !event.getOrganizer().getId().equals(organizerId)) {
            throw new AccessDeniedException("Bạn chỉ có thể xem danh sách đăng ký của sự kiện do mình tổ chức");
        }

        return getEventRegistrations(eventId);
    }

    @Transactional(readOnly = true)
    public List<TicketDto> getEventRegistrations(Long eventId) {
        return registrationRepository.findByEventIdOrderByRegisteredAtAsc(eventId).stream()
                .map(this::toTicketDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public TicketDto getTicketByCode(String code) {
        Registration reg = registrationRepository.findByRegistrationCode(code)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy vé"));
        return toTicketDto(reg);
    }

    public TicketDto toTicketDto(Registration reg) {
        boolean isCheckedIn = checkInRepository.existsByRegistrationId(reg.getId());
        LocalDateTime checkInTime = null;
        if (isCheckedIn) {
            checkInTime = checkInRepository.findByRegistrationId(reg.getId())
                    .map(CheckIn::getCheckInTime)
                    .orElse(null);
        }

        String qrBase64 = null;
        if (reg.getStatus() == RegistrationStatus.CONFIRMED) {
            qrBase64 = qrCodeService.generateQrCodeBase64(reg.getQrCodeToken());
        }

        String seatDisplay;
        if (reg.getSeat() != null) {
            seatDisplay = reg.getSeat().getSeatCode();
        } else if (reg.getSection() != null) {
            seatDisplay = reg.getSection().getName() + " (Khu đứng/Tự do)";
        } else {
            seatDisplay = "Không chọn chỗ trước";
        }

        TicketType tt = reg.getTicketType();
        VenueSection sec = reg.getSection() != null ? reg.getSection() : (reg.getSeat() != null ? reg.getSeat().getSection() : null);
        TicketOrder order = reg.getOrder();

        return TicketDto.builder()
                .id(reg.getId())
                .registrationCode(reg.getRegistrationCode())
                .orderCode(order != null ? order.getOrderCode() : null)
                .eventId(reg.getEvent().getId())
                .eventTitle(reg.getEvent().getTitle())
                .eventStartTime(reg.getEvent().getStartTime())
                .eventEndTime(reg.getEvent().getEndTime())
                .eventStatus(reg.getEvent().getStatus() != null ? reg.getEvent().getStatus().name() : null)
                .eventLocation(reg.getEvent().getLocation())
                .userId(reg.getUser().getId())
                .userName(reg.getUser().getFullName())
                .userEmail(reg.getUser().getEmail())
                .userPhone(reg.getUser().getPhone())
                .seatCode(seatDisplay)
                .ticketTypeId(tt != null ? tt.getId() : null)
                .ticketTypeName(tt != null ? tt.getName() : (reg.getSeat() != null ? reg.getSeat().getSeatType() : "Tiêu chuẩn"))
                .ticketTypeColor(tt != null ? tt.getColor() : "#4f46e5")
                .sectionId(sec != null ? sec.getId() : null)
                .sectionName(sec != null ? sec.getName() : null)
                .unitPrice(reg.getUnitPrice() != null ? reg.getUnitPrice() : BigDecimal.ZERO)
                .paymentStatus(order != null ? order.getPaymentStatus() : PaymentStatus.PAID)
                .qrCodeToken(reg.getQrCodeToken())
                .qrCodeImageBase64(qrBase64)
                .status(reg.getStatus())
                .isCheckedIn(isCheckedIn)
                .checkInTime(checkInTime)
                .registeredAt(reg.getRegisteredAt())
                .cancelledAt(reg.getCancelledAt())
                .build();
    }
}
