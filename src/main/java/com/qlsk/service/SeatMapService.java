package com.qlsk.service;

import com.qlsk.dto.EventDtos.*;
import com.qlsk.dto.PaymentDtos.SeatHoldResponse;
import com.qlsk.entity.*;
import com.qlsk.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SeatMapService {

    @PersistenceContext
    private final EntityManager entityManager;

    private final EventRepository eventRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final VenueSectionRepository venueSectionRepository;
    private final SeatRepository seatRepository;
    private final RegistrationRepository registrationRepository;
    private final UserRepository userRepository;

    @Value("${app.payment.hold-ttl-seconds:600}")
    private long holdTtlSeconds;

    @Transactional
    public void applyEventSeatingAndTiers(Event event,
                                          Boolean hasSeatMapReq,
                                          Integer seatRowsReq,
                                          Integer seatColsReq,
                                          SeatMapMode requestedMode,
                                          Integer maxTicketsPerUser,
                                          List<TicketTypeInputDto> ticketTypeInputs,
                                          SeatMapConfigInputDto seatMapConfig,
                                          boolean isUpdate) {
        if (isUpdate) {
            clearEventSeatingAndTiers(event.getId());
        }

        boolean hasCustomConfig = requestedMode == SeatMapMode.CUSTOM
                || (seatMapConfig != null && seatMapConfig.getSections() != null && !seatMapConfig.getSections().isEmpty());
        boolean hasTicketInputs = ticketTypeInputs != null && !ticketTypeInputs.isEmpty();

        if (maxTicketsPerUser != null && maxTicketsPerUser > 0) {
            event.setMaxTicketsPerUser(maxTicketsPerUser);
        } else if (hasTicketInputs && event.getMaxTicketsPerUser() == null) {
            int maxTierQty = ticketTypeInputs.stream()
                    .map(t -> t.getMaxQtyPerOrder() != null ? t.getMaxQtyPerOrder() : 6)
                    .max(Integer::compareTo)
                    .orElse(6);
            event.setMaxTicketsPerUser(Math.max(1, maxTierQty));
        }

        if (hasCustomConfig) {
            applyCustomLayout(event, ticketTypeInputs, seatMapConfig);
            return;
        }

        boolean enableGrid = Boolean.TRUE.equals(hasSeatMapReq) || requestedMode == SeatMapMode.GRID;
        if (enableGrid) {
            applyGridLayout(event, seatRowsReq, seatColsReq, ticketTypeInputs);
            return;
        }

        // NONE mode (No Seat Map)
        event.setHasSeatMap(false);
        event.setSeatMapMode(SeatMapMode.NONE);
        event.setSeatRows(0);
        event.setSeatCols(0);

        if (hasTicketInputs) {
            List<TicketType> savedTiers = saveTicketTypes(event, ticketTypeInputs);
            int totalQuota = savedTiers.stream()
                    .mapToInt(t -> t.getQuota() != null ? Math.max(0, t.getQuota()) : 0)
                    .sum();
            if (totalQuota <= 0) {
                throw new RuntimeException("Tổng số lượng vé của các hạng vé phải lớn hơn 0");
            }
            event.setMaxAttendees(totalQuota);
        }
    }

    @Transactional
    public void clearEventSeatingAndTiers(Long eventId) {
        seatRepository.deleteByEventId(eventId);
        venueSectionRepository.deleteByEventId(eventId);
        ticketTypeRepository.deleteByEventId(eventId);
        entityManager.flush();
    }

    private List<TicketType> saveTicketTypes(Event event, List<TicketTypeInputDto> inputs) {
        if (inputs == null || inputs.isEmpty()) {
            return Collections.emptyList();
        }
        List<TicketType> entities = new ArrayList<>();
        int idx = 0;
        for (TicketTypeInputDto in : inputs) {
            if (in.getName() == null || in.getName().trim().isEmpty()) {
                throw new RuntimeException("Tên hạng mục vé không được để trống");
            }
            boolean free = Boolean.TRUE.equals(in.getIsFree())
                    || in.getPrice() == null
                    || in.getPrice().compareTo(BigDecimal.ZERO) <= 0;
            BigDecimal price = free ? BigDecimal.ZERO : in.getPrice();
            if (price.compareTo(BigDecimal.ZERO) < 0) {
                throw new RuntimeException("Giá vé không được âm");
            }
            int minQ = in.getMinQtyPerOrder() != null && in.getMinQtyPerOrder() >= 1 ? in.getMinQtyPerOrder() : 1;
            int maxQ = in.getMaxQtyPerOrder() != null && in.getMaxQtyPerOrder() >= minQ ? in.getMaxQtyPerOrder() : Math.max(6, minQ);
            if (in.getSaleStartTime() != null && in.getSaleEndTime() != null
                    && in.getSaleEndTime().isBefore(in.getSaleStartTime())) {
                throw new RuntimeException("Thời gian kết thúc mở bán vé phải sau thời gian bắt đầu");
            }

            String code = (in.getCode() != null && !in.getCode().trim().isEmpty())
                    ? in.getCode().trim()
                    : "TIER_" + (idx + 1);

            TicketType tier = TicketType.builder()
                    .event(event)
                    .code(code)
                    .name(in.getName().trim())
                    .price(price)
                    .originalPrice(in.getOriginalPrice() != null ? in.getOriginalPrice() : price)
                    .isFree(free)
                    .color(in.getColor() != null && !in.getColor().trim().isEmpty() ? in.getColor().trim() : "#3b82f6")
                    .quota(in.getQuota() != null && in.getQuota() >= 0 ? in.getQuota() : 0)
                    .soldCount(0)
                    .minQtyPerOrder(minQ)
                    .maxQtyPerOrder(maxQ)
                    .saleStartTime(in.getSaleStartTime())
                    .saleEndTime(in.getSaleEndTime())
                    .description(in.getDescription())
                    .sortOrder(in.getSortOrder() != null ? in.getSortOrder() : idx)
                    .isActive(in.getIsActive() == null || Boolean.TRUE.equals(in.getIsActive()))
                    .build();
            entities.add(tier);
            idx++;
        }
        return ticketTypeRepository.saveAll(entities);
    }

    private void applyGridLayout(Event event,
                                 Integer rows,
                                 Integer cols,
                                 List<TicketTypeInputDto> ticketTypeInputs) {
        if (rows == null || cols == null || rows < 1 || rows > 26 || cols < 1 || cols > 30) {
            throw new RuntimeException("Số hàng ghế phải từ 1-26 và số ghế mỗi hàng phải từ 1-30");
        }

        event.setHasSeatMap(true);
        event.setSeatMapMode(SeatMapMode.GRID);
        event.setSeatRows(rows);
        event.setSeatCols(cols);

        List<TicketType> savedTiers = (ticketTypeInputs != null && !ticketTypeInputs.isEmpty())
                ? saveTicketTypes(event, ticketTypeInputs)
                : Collections.emptyList();

        TicketType vipTier = null;
        TicketType standardTier = null;
        if (!savedTiers.isEmpty()) {
            vipTier = savedTiers.get(0);
            standardTier = savedTiers.size() > 1 ? savedTiers.get(1) : savedTiers.get(0);
        }

        double seatGap = 42.0;
        double rowGap = 44.0;
        double totalW = Math.max(460.0, cols * seatGap + 120.0);
        double totalH = Math.max(320.0, rows * rowGap + 180.0);
        event.setMapViewportWidth(Math.max(1000.0, totalW + 160.0));
        event.setMapViewportHeight(Math.max(700.0, totalH + 120.0));

        double originX = (event.getMapViewportWidth() - (cols - 1) * seatGap) / 2.0;
        double originY = 180.0;

        VenueSection mainSection = venueSectionRepository.save(VenueSection.builder()
                .event(event)
                .ticketType(standardTier)
                .code("SEC_MAIN")
                .name("Khu vực chính")
                .sectionType(SectionType.SEATED)
                .shapeType("RECT")
                .posX(originX - 45.0)
                .posY(originY - 36.0)
                .width((cols - 1) * seatGap + 90.0)
                .height((rows - 1) * rowGap + 72.0)
                .fillColor("#1e293b")
                .rowCount(rows)
                .colCount(cols)
                .rowGap(rowGap)
                .seatGap(seatGap)
                .rowPrefix("")
                .numberingRule("L_TO_R")
                .sortOrder(1)
                .build());

        List<Seat> seats = new ArrayList<>(rows * cols);
        Map<Long, Integer> tierSeatCounts = new HashMap<>();

        for (int r = 1; r <= rows; r++) {
            char rowLetter = (char) ('A' + (r - 1));
            boolean isVipRow = r <= 2;
            TicketType rowTier = isVipRow ? vipTier : standardTier;
            String seatTypeName = rowTier != null ? rowTier.getName() : (isVipRow ? "VIP" : "STANDARD");

            for (int c = 1; c <= cols; c++) {
                String seatCode = rowLetter + String.valueOf(c);
                double px = originX + (c - 1) * seatGap;
                double py = originY + (r - 1) * rowGap;
                Seat seat = Seat.builder()
                        .event(event)
                        .section(mainSection)
                        .ticketType(rowTier)
                        .seatCode(seatCode)
                        .rowLabel(String.valueOf(rowLetter))
                        .seatLabel(String.valueOf(c))
                        .seatRow(r)
                        .seatCol(c)
                        .posX(px)
                        .posY(py)
                        .radius(14.0)
                        .angle(0.0)
                        .seatType(seatTypeName)
                        .status(SeatStatus.AVAILABLE)
                        .isBooked(false)
                        .build();
                seats.add(seat);
                if (rowTier != null) {
                    tierSeatCounts.merge(rowTier.getId(), 1, Integer::sum);
                }
            }
        }
        seatRepository.saveAll(seats);

        if (!savedTiers.isEmpty()) {
            for (TicketType t : savedTiers) {
                t.setQuota(tierSeatCounts.getOrDefault(t.getId(), 0));
            }
            ticketTypeRepository.saveAll(savedTiers);
        }
        event.setMaxAttendees(seats.size());
    }

    private void applyCustomLayout(Event event,
                                   List<TicketTypeInputDto> ticketTypeInputs,
                                   SeatMapConfigInputDto config) {
        if (config == null || config.getSections() == null || config.getSections().isEmpty()) {
            throw new RuntimeException("Sơ đồ tùy chỉnh phải có ít nhất một phân khu hoặc khối ghế");
        }

        List<TicketType> savedTiers = saveTicketTypes(event, ticketTypeInputs);
        Map<String, TicketType> tierByCode = new HashMap<>();
        Map<Long, TicketType> tierById = new HashMap<>();
        for (TicketType t : savedTiers) {
            if (t.getCode() != null) tierByCode.put(t.getCode(), t);
            tierById.put(t.getId(), t);
        }

        event.setHasSeatMap(true);
        event.setSeatMapMode(SeatMapMode.CUSTOM);
        event.setMapViewportWidth(config.getViewportWidth() != null && config.getViewportWidth() >= 400 ? config.getViewportWidth() : 1200.0);
        event.setMapViewportHeight(config.getViewportHeight() != null && config.getViewportHeight() >= 300 ? config.getViewportHeight() : 800.0);
        event.setMapBackgroundUrl(config.getBackgroundUrl());

        List<Seat> allSeats = new ArrayList<>();
        Set<String> seenSeatCodes = new HashSet<>();
        Map<Long, Integer> tierCapacityTotals = new HashMap<>();
        int totalPlayableCapacity = 0;
        int maxRowSeen = 0;
        int maxColSeen = 0;

        int sIdx = 0;
        for (VenueSectionInputDto secIn : config.getSections()) {
            SectionType sType = secIn.getSectionType() != null ? secIn.getSectionType() : SectionType.SEATED;
            TicketType sectionTier = resolveTier(secIn.getTicketTypeId(), secIn.getTicketTypeCode(), tierById, tierByCode);

            if (sType != SectionType.STAGE && sectionTier == null && !savedTiers.isEmpty()) {
                sectionTier = savedTiers.get(0);
            }

            String secCode = (secIn.getCode() != null && !secIn.getCode().trim().isEmpty())
                    ? secIn.getCode().trim()
                    : "SEC_" + (sIdx + 1);
            String secName = (secIn.getName() != null && !secIn.getName().trim().isEmpty())
                    ? secIn.getName().trim()
                    : (sType == SectionType.STAGE ? "Sân khấu" : "Khu " + (sIdx + 1));

            int standingCap = (sType == SectionType.STANDING)
                    ? Math.max(1, secIn.getCapacity() != null ? secIn.getCapacity() : 20)
                    : 0;

            VenueSection section = venueSectionRepository.save(VenueSection.builder()
                    .event(event)
                    .ticketType(sType == SectionType.STAGE ? null : sectionTier)
                    .code(secCode)
                    .name(secName)
                    .sectionType(sType)
                    .shapeType(secIn.getShapeType() != null ? secIn.getShapeType() : "RECT")
                    .posX(secIn.getPosX() != null ? secIn.getPosX() : 100.0)
                    .posY(secIn.getPosY() != null ? secIn.getPosY() : 100.0)
                    .width(secIn.getWidth() != null ? secIn.getWidth() : 260.0)
                    .height(secIn.getHeight() != null ? secIn.getHeight() : 150.0)
                    .rotation(secIn.getRotation() != null ? secIn.getRotation() : 0.0)
                    .curveAngle(secIn.getCurveAngle() != null ? secIn.getCurveAngle() : 0.0)
                    .svgPath(secIn.getSvgPath())
                    .fillColor(secIn.getFillColor() != null ? secIn.getFillColor() : (sectionTier != null ? sectionTier.getColor() : "#334155"))
                    .capacity(standingCap)
                    .soldCount(0)
                    .rowCount(secIn.getRowCount() != null ? secIn.getRowCount() : 0)
                    .colCount(secIn.getColCount() != null ? secIn.getColCount() : 0)
                    .rowGap(secIn.getRowGap() != null ? secIn.getRowGap() : 36.0)
                    .seatGap(secIn.getSeatGap() != null ? secIn.getSeatGap() : 34.0)
                    .rowPrefix(secIn.getRowPrefix())
                    .numberingRule(secIn.getNumberingRule() != null ? secIn.getNumberingRule() : "L_TO_R")
                    .sortOrder(secIn.getSortOrder() != null ? secIn.getSortOrder() : sIdx)
                    .build());

            if (sType == SectionType.STANDING) {
                totalPlayableCapacity += standingCap;
                if (sectionTier != null) {
                    tierCapacityTotals.merge(sectionTier.getId(), standingCap, Integer::sum);
                }
            } else if (sType == SectionType.SEATED) {
                List<CustomSeatInputDto> customSeats = secIn.getSeats();
                if (customSeats != null && !customSeats.isEmpty()) {
                    for (CustomSeatInputDto seatIn : customSeats) {
                        TicketType seatTier = resolveTier(seatIn.getTicketTypeId(), seatIn.getTicketTypeCode(), tierById, tierByCode);
                        if (seatTier == null) seatTier = sectionTier;

                        String baseCode = (seatIn.getSeatCode() != null && !seatIn.getSeatCode().trim().isEmpty())
                                ? seatIn.getSeatCode().trim()
                                : secCode + "-" + (allSeats.size() + 1);
                        String uniqueCode = ensureUniqueSeatCode(baseCode, seenSeatCodes);

                        int rowNum = seatIn.getSeatRow() != null ? seatIn.getSeatRow() : 1;
                        int colNum = seatIn.getSeatCol() != null ? seatIn.getSeatCol() : 1;
                        maxRowSeen = Math.max(maxRowSeen, rowNum);
                        maxColSeen = Math.max(maxColSeen, colNum);

                        SeatStatus st = seatIn.getStatus() == SeatStatus.BLOCKED ? SeatStatus.BLOCKED : SeatStatus.AVAILABLE;
                        Seat seat = Seat.builder()
                                .event(event)
                                .section(section)
                                .ticketType(seatTier)
                                .seatCode(uniqueCode)
                                .rowLabel(seatIn.getRowLabel() != null ? seatIn.getRowLabel() : rowIndexToLabel(rowNum))
                                .seatLabel(seatIn.getSeatLabel() != null ? seatIn.getSeatLabel() : String.valueOf(colNum))
                                .seatRow(rowNum)
                                .seatCol(colNum)
                                .posX(seatIn.getPosX() != null ? seatIn.getPosX() : section.getPosX() + colNum * 34.0)
                                .posY(seatIn.getPosY() != null ? seatIn.getPosY() : section.getPosY() + rowNum * 36.0)
                                .radius(seatIn.getRadius() != null ? seatIn.getRadius() : 13.0)
                                .angle(seatIn.getAngle() != null ? seatIn.getAngle() : 0.0)
                                .seatType(seatTier != null ? seatTier.getName() : "STANDARD")
                                .status(st)
                                .isBooked(false)
                                .build();
                        allSeats.add(seat);
                        if (st != SeatStatus.BLOCKED) {
                            totalPlayableCapacity++;
                            if (seatTier != null) {
                                tierCapacityTotals.merge(seatTier.getId(), 1, Integer::sum);
                            }
                        }
                    }
                } else {
                    int rCount = Math.max(1, secIn.getRowCount() != null ? secIn.getRowCount() : 4);
                    int cCount = Math.max(1, secIn.getColCount() != null ? secIn.getColCount() : 8);
                    double rGap = section.getRowGap() != null ? section.getRowGap() : 36.0;
                    double sGap = section.getSeatGap() != null ? section.getSeatGap() : 34.0;
                    double cx = section.getPosX() + section.getWidth() / 2.0;
                    double cy = section.getPosY() + section.getHeight() / 2.0;
                    double rad = Math.toRadians(section.getRotation() != null ? section.getRotation() : 0.0);
                    double curve = section.getCurveAngle() != null ? section.getCurveAngle() : 0.0;
                    String prefix = section.getRowPrefix() != null ? section.getRowPrefix().trim() : "";

                    for (int r = 1; r <= rCount; r++) {
                        String rowLbl = prefix + rowIndexToLabel(r);
                        for (int c = 1; c <= cCount; c++) {
                            int labelNum = computeSeatNumber(c, cCount, section.getNumberingRule());
                            double lx = (c - (cCount + 1) / 2.0) * sGap;
                            double ly = (r - (rCount + 1) / 2.0) * rGap;
                            if (Math.abs(curve) > 0.5) {
                                double norm = cCount > 1 ? ((c - 1.0) / (cCount - 1.0)) * 2.0 - 1.0 : 0.0;
                                double arcLift = (1.0 - norm * norm) * (curve * 0.45);
                                ly -= arcLift;
                            }
                            double wx = cx + lx * Math.cos(rad) - ly * Math.sin(rad);
                            double wy = cy + lx * Math.sin(rad) + ly * Math.cos(rad);

                            String baseCode = (secCode + "-" + rowLbl + labelNum);
                            String uniqueCode = ensureUniqueSeatCode(baseCode, seenSeatCodes);
                            maxRowSeen = Math.max(maxRowSeen, r);
                            maxColSeen = Math.max(maxColSeen, c);

                            Seat seat = Seat.builder()
                                    .event(event)
                                    .section(section)
                                    .ticketType(sectionTier)
                                    .seatCode(uniqueCode)
                                    .rowLabel(rowLbl)
                                    .seatLabel(String.valueOf(labelNum))
                                    .seatRow(r)
                                    .seatCol(c)
                                    .posX(Math.round(wx * 10.0) / 10.0)
                                    .posY(Math.round(wy * 10.0) / 10.0)
                                    .radius(13.0)
                                    .angle(section.getRotation() != null ? section.getRotation() : 0.0)
                                    .seatType(sectionTier != null ? sectionTier.getName() : "STANDARD")
                                    .status(SeatStatus.AVAILABLE)
                                    .isBooked(false)
                                    .build();
                            allSeats.add(seat);
                            totalPlayableCapacity++;
                            if (sectionTier != null) {
                                tierCapacityTotals.merge(sectionTier.getId(), 1, Integer::sum);
                            }
                        }
                    }
                }
            }
            sIdx++;
        }

        if (totalPlayableCapacity <= 0) {
            throw new RuntimeException("Sơ đồ tùy chỉnh phải có ít nhất 1 chỗ ngồi hoặc sức chứa khu vực khả dụng");
        }

        seatRepository.saveAll(allSeats);
        event.setSeatRows(maxRowSeen);
        event.setSeatCols(maxColSeen);
        event.setMaxAttendees(totalPlayableCapacity);

        for (TicketType t : savedTiers) {
            int mappedCount = tierCapacityTotals.getOrDefault(t.getId(), 0);
            if (mappedCount > 0) {
                t.setQuota(mappedCount);
            }
        }
        if (!savedTiers.isEmpty()) {
            ticketTypeRepository.saveAll(savedTiers);
        }
    }

    private TicketType resolveTier(Long id, String code, Map<Long, TicketType> byId, Map<String, TicketType> byCode) {
        if (id != null && byId.containsKey(id)) return byId.get(id);
        if (code != null && byCode.containsKey(code.trim())) return byCode.get(code.trim());
        return null;
    }

    private String ensureUniqueSeatCode(String raw, Set<String> seen) {
        String candidate = raw.length() > 30 ? raw.substring(0, 30) : raw;
        if (seen.add(candidate)) return candidate;
        int n = 2;
        while (true) {
            String suffix = "_" + n;
            String base = candidate.length() + suffix.length() > 30
                    ? candidate.substring(0, 30 - suffix.length()) : candidate;
            String alt = base + suffix;
            if (seen.add(alt)) return alt;
            n++;
        }
    }

    private int computeSeatNumber(int colIndex, int colCount, String rule) {
        if ("R_TO_L".equalsIgnoreCase(rule)) {
            return colCount - colIndex + 1;
        }
        if ("ODD_EVEN".equalsIgnoreCase(rule)) {
            int mid = (colCount + 1) / 2;
            if (colIndex <= mid) {
                return (mid - colIndex) * 2 + 1;
            }
            return (colIndex - mid) * 2;
        }
        return colIndex;
    }

    private String rowIndexToLabel(int row) {
        if (row <= 0) return "A";
        StringBuilder sb = new StringBuilder();
        int r = row;
        while (r > 0) {
            r--;
            sb.insert(0, (char) ('A' + (r % 26)));
            r /= 26;
        }
        return sb.toString();
    }

    @Transactional
    public SeatMapResponseDto getSeatMap(Long eventId, Long currentUserId) {
        releaseExpiredSeatHoldsInternal();
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện với ID: " + eventId));

        List<TicketTypeDto> tierDtos = getTicketTypeDtos(eventId);
        List<VenueSection> sections = venueSectionRepository.findByEventIdOrderBySortOrderAscIdAsc(eventId);
        List<Seat> seats = seatRepository.findByEventIdOrderBySeatRowAscSeatColAsc(eventId);

        List<VenueSectionDto> sectionDtos = sections.stream().map(sec -> {
            TicketType tt = sec.getTicketType();
            int cap = sec.getCapacity() != null ? sec.getCapacity() : 0;
            int sold = sec.getSoldCount() != null ? sec.getSoldCount() : 0;
            return VenueSectionDto.builder()
                    .id(sec.getId())
                    .code(sec.getCode())
                    .name(sec.getName())
                    .sectionType(sec.getSectionType())
                    .shapeType(sec.getShapeType())
                    .ticketTypeId(tt != null ? tt.getId() : null)
                    .ticketTypeCode(tt != null ? tt.getCode() : null)
                    .ticketTypeName(tt != null ? tt.getName() : null)
                    .color(tt != null ? tt.getColor() : sec.getFillColor())
                    .price(tt != null ? tt.getPrice() : BigDecimal.ZERO)
                    .posX(sec.getPosX())
                    .posY(sec.getPosY())
                    .width(sec.getWidth())
                    .height(sec.getHeight())
                    .rotation(sec.getRotation())
                    .curveAngle(sec.getCurveAngle())
                    .svgPath(sec.getSvgPath())
                    .fillColor(sec.getFillColor())
                    .capacity(cap)
                    .soldCount(sold)
                    .remainingCapacity(Math.max(0, cap - sold))
                    .rowCount(sec.getRowCount())
                    .colCount(sec.getColCount())
                    .rowGap(sec.getRowGap())
                    .seatGap(sec.getSeatGap())
                    .rowPrefix(sec.getRowPrefix())
                    .numberingRule(sec.getNumberingRule())
                    .sortOrder(sec.getSortOrder())
                    .build();
        }).collect(Collectors.toList());

        List<SeatDto> seatDtos = seats.stream()
                .map(s -> toSeatDto(s, currentUserId))
                .collect(Collectors.toList());

        // For legacy GRID events without explicit TicketType/VenueSection rows, synthesize display metadata
        if (tierDtos.isEmpty() && Boolean.TRUE.equals(event.getHasSeatMap())) {
            int vipCount = (int) seats.stream().filter(s -> "VIP".equalsIgnoreCase(s.getSeatType())).count();
            int stdCount = seats.size() - vipCount;
            int vipSold = (int) seats.stream().filter(s -> "VIP".equalsIgnoreCase(s.getSeatType()) && Boolean.TRUE.equals(s.getIsBooked())).count();
            int stdSold = (int) seats.stream().filter(s -> !"VIP".equalsIgnoreCase(s.getSeatType()) && Boolean.TRUE.equals(s.getIsBooked())).count();
            List<TicketTypeDto> virtualTiers = new ArrayList<>();
            if (vipCount > 0) {
                virtualTiers.add(TicketTypeDto.builder()
                        .id(-1L).code("VIP").name("VIP").price(BigDecimal.ZERO).originalPrice(BigDecimal.ZERO)
                        .isFree(true).color("#f59e0b").quota(vipCount).soldCount(vipSold)
                        .remainingQuota(Math.max(0, vipCount - vipSold)).minQtyPerOrder(1).maxQtyPerOrder(1)
                        .status(vipSold >= vipCount ? "SOLD_OUT" : "BOOK_NOW").build());
            }
            if (stdCount > 0) {
                virtualTiers.add(TicketTypeDto.builder()
                        .id(-2L).code("STANDARD").name("STANDARD").price(BigDecimal.ZERO).originalPrice(BigDecimal.ZERO)
                        .isFree(true).color("#64748b").quota(stdCount).soldCount(stdSold)
                        .remainingQuota(Math.max(0, stdCount - stdSold)).minQtyPerOrder(1).maxQtyPerOrder(1)
                        .status(stdSold >= stdCount ? "SOLD_OUT" : "BOOK_NOW").build());
            }
            tierDtos = virtualTiers;
        }

        if (sectionDtos.isEmpty() && !seats.isEmpty()) {
            double minX = seats.stream().mapToDouble(s -> s.getPosX() != null ? s.getPosX() : (160.0 + (s.getSeatCol() - 1) * 42.0)).min().orElse(160.0);
            double maxX = seats.stream().mapToDouble(s -> s.getPosX() != null ? s.getPosX() : (160.0 + (s.getSeatCol() - 1) * 42.0)).max().orElse(600.0);
            double minY = seats.stream().mapToDouble(s -> s.getPosY() != null ? s.getPosY() : (180.0 + (s.getSeatRow() - 1) * 44.0)).min().orElse(180.0);
            double maxY = seats.stream().mapToDouble(s -> s.getPosY() != null ? s.getPosY() : (180.0 + (s.getSeatRow() - 1) * 44.0)).max().orElse(420.0);
            sectionDtos = List.of(
                    VenueSectionDto.builder()
                            .id(-1L).code("STAGE").name("SÂN KHẤU TRUNG TÂM").sectionType(SectionType.STAGE)
                            .shapeType("RECT").posX(minX).posY(Math.max(30.0, minY - 110.0))
                            .width(Math.max(240.0, maxX - minX)).height(56.0).fillColor("#334155").sortOrder(0).build(),
                    VenueSectionDto.builder()
                            .id(-2L).code("GRID_MAIN").name("Khu vực ghế ngồi").sectionType(SectionType.SEATED)
                            .shapeType("RECT").posX(minX - 40.0).posY(minY - 30.0)
                            .width((maxX - minX) + 80.0).height((maxY - minY) + 60.0).fillColor("#1e293b").sortOrder(1).build()
            );
        }

        return SeatMapResponseDto.builder()
                .eventId(event.getId())
                .eventTitle(event.getTitle())
                .seatMapMode(event.getSeatMapMode() != null ? event.getSeatMapMode()
                        : (Boolean.TRUE.equals(event.getHasSeatMap()) ? SeatMapMode.GRID : SeatMapMode.NONE))
                .viewportWidth(event.getMapViewportWidth() != null ? event.getMapViewportWidth() : 1200.0)
                .viewportHeight(event.getMapViewportHeight() != null ? event.getMapViewportHeight() : 800.0)
                .backgroundUrl(event.getMapBackgroundUrl())
                .maxTicketsPerUser(resolveMaxTicketsPerUser(event))
                .holdTtlSeconds(holdTtlSeconds)
                .ticketTypes(tierDtos)
                .sections(sectionDtos)
                .seats(seatDtos)
                .build();
    }

    @Transactional(readOnly = true)
    public List<TicketTypeDto> getTicketTypeDtos(Long eventId) {
        LocalDateTime now = LocalDateTime.now();
        return ticketTypeRepository.findByEventIdOrderBySortOrderAscIdAsc(eventId).stream()
                .map(t -> toTicketTypeDto(t, now))
                .collect(Collectors.toList());
    }

    public TicketTypeDto toTicketTypeDto(TicketType t, LocalDateTime now) {
        int quota = t.getQuota() != null ? t.getQuota() : 0;
        int sold = t.getSoldCount() != null ? t.getSoldCount() : 0;
        int remaining = Math.max(0, quota - sold);

        String st = "BOOK_NOW";
        if (remaining <= 0) {
            st = "SOLD_OUT";
        } else if (t.getSaleStartTime() != null && now.isBefore(t.getSaleStartTime())) {
            st = "UPCOMING";
        } else if (t.getSaleEndTime() != null && now.isAfter(t.getSaleEndTime())) {
            st = "ENDED";
        }

        return TicketTypeDto.builder()
                .id(t.getId())
                .code(t.getCode())
                .name(t.getName())
                .price(t.getPrice())
                .originalPrice(t.getOriginalPrice())
                .isFree(t.getIsFree())
                .color(t.getColor())
                .quota(quota)
                .soldCount(sold)
                .remainingQuota(remaining)
                .minQtyPerOrder(t.getMinQtyPerOrder())
                .maxQtyPerOrder(t.getMaxQtyPerOrder())
                .saleStartTime(t.getSaleStartTime())
                .saleEndTime(t.getSaleEndTime())
                .description(t.getDescription())
                .sortOrder(t.getSortOrder())
                .isActive(t.getIsActive())
                .status(st)
                .build();
    }

    public SeatDto toSeatDto(Seat seat, Long currentUserId) {
        LocalDateTime now = LocalDateTime.now();
        SeatStatus effectiveStatus = resolveEffectiveSeatStatus(seat, now);
        TicketType tt = seat.getTicketType();
        VenueSection sec = seat.getSection();

        String color = tt != null ? tt.getColor()
                : ("VIP".equalsIgnoreCase(seat.getSeatType()) ? "#f59e0b" : "#64748b");
        BigDecimal price = tt != null ? tt.getPrice() : BigDecimal.ZERO;
        double px = seat.getPosX() != null ? seat.getPosX() : (160.0 + (seat.getSeatCol() - 1) * 42.0);
        double py = seat.getPosY() != null ? seat.getPosY() : (180.0 + (seat.getSeatRow() - 1) * 44.0);
        boolean heldByMe = effectiveStatus == SeatStatus.HELD
                && currentUserId != null
                && currentUserId.equals(seat.getHeldByUserId());

        return SeatDto.builder()
                .id(seat.getId())
                .eventId(seat.getEvent().getId())
                .sectionId(sec != null ? sec.getId() : null)
                .sectionName(sec != null ? sec.getName() : "Khu vực chính")
                .ticketTypeId(tt != null ? tt.getId() : null)
                .ticketTypeName(tt != null ? tt.getName() : seat.getSeatType())
                .price(price)
                .color(color)
                .seatCode(seat.getSeatCode())
                .rowLabel(seat.getRowLabel() != null ? seat.getRowLabel() : rowIndexToLabel(seat.getSeatRow()))
                .seatLabel(seat.getSeatLabel() != null ? seat.getSeatLabel() : String.valueOf(seat.getSeatCol()))
                .seatRow(seat.getSeatRow())
                .seatCol(seat.getSeatCol())
                .posX(px)
                .posY(py)
                .radius(seat.getRadius() != null ? seat.getRadius() : 14.0)
                .angle(seat.getAngle() != null ? seat.getAngle() : 0.0)
                .seatType(seat.getSeatType())
                .status(effectiveStatus)
                .isBooked(effectiveStatus == SeatStatus.BOOKED)
                .heldByCurrentUser(heldByMe)
                .holdExpiresAt(effectiveStatus == SeatStatus.HELD ? seat.getHoldExpiresAt() : null)
                .build();
    }

    public SeatStatus resolveEffectiveSeatStatus(Seat seat, LocalDateTime now) {
        if (Boolean.TRUE.equals(seat.getIsBooked()) || seat.getStatus() == SeatStatus.BOOKED) {
            return SeatStatus.BOOKED;
        }
        if (seat.getStatus() == SeatStatus.BLOCKED) {
            return SeatStatus.BLOCKED;
        }
        if (seat.getStatus() == SeatStatus.HELD) {
            if (seat.getHoldExpiresAt() != null && seat.getHoldExpiresAt().isAfter(now)) {
                return SeatStatus.HELD;
            }
            return SeatStatus.AVAILABLE;
        }
        return SeatStatus.AVAILABLE;
    }

    public int resolveMaxTicketsPerUser(Event event) {
        if (event.getMaxTicketsPerUser() != null && event.getMaxTicketsPerUser() > 0) {
            return event.getMaxTicketsPerUser();
        }
        List<TicketType> tiers = ticketTypeRepository.findByEventIdOrderBySortOrderAscIdAsc(event.getId());
        if (!tiers.isEmpty()) {
            return tiers.stream()
                    .map(t -> t.getMaxQtyPerOrder() != null ? t.getMaxQtyPerOrder() : 6)
                    .max(Integer::compareTo)
                    .orElse(6);
        }
        return 1;
    }

    @Transactional
    public SeatHoldResponse holdSeats(Long eventId, Long userId, List<Long> seatIds) {
        if (seatIds == null || seatIds.isEmpty()) {
            releaseUserHolds(eventId, userId, null);
            return SeatHoldResponse.builder()
                    .heldSeatIds(Collections.emptyList())
                    .holdExpiresAt(null)
                    .remainingSeconds(0)
                    .build();
        }

        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));
        if (event.getStatus() != EventStatus.OPEN_FOR_REGISTRATION) {
            throw new RuntimeException("Sự kiện hiện không mở đăng ký");
        }

        LocalDateTime now = LocalDateTime.now();
        int limit = resolveMaxTicketsPerUser(event);
        long existingUserTickets = registrationRepository.countActiveByEventIdAndUserId(eventId, userId, now);
        List<Long> distinctIds = seatIds.stream().distinct().collect(Collectors.toList());
        if (existingUserTickets + distinctIds.size() > limit) {
            throw new RuntimeException("Bạn chỉ được giữ/đặt tối đa " + limit + " vé cho sự kiện này");
        }

        // Release previously held seats by this user that are NOT bound to an active order
        List<Seat> oldHolds = seatRepository.findByEventIdAndHeldByUserIdAndStatus(eventId, userId, SeatStatus.HELD);
        for (Seat s : oldHolds) {
            if (s.getHoldOrderCode() == null && !distinctIds.contains(s.getId())) {
                s.setStatus(SeatStatus.AVAILABLE);
                s.setHeldByUserId(null);
                s.setHoldExpiresAt(null);
            }
        }

        List<Seat> lockedSeats = seatRepository.findAllByIdInForUpdate(distinctIds);
        if (lockedSeats.size() != distinctIds.size()) {
            throw new RuntimeException("Một số ghế được chọn không tồn tại");
        }

        LocalDateTime expiresAt = now.plusSeconds(Math.max(120, Math.min(holdTtlSeconds, 900)));
        for (Seat seat : lockedSeats) {
            if (!seat.getEvent().getId().equals(eventId)) {
                throw new RuntimeException("Ghế " + seat.getSeatCode() + " không thuộc sự kiện này");
            }
            SeatStatus eff = resolveEffectiveSeatStatus(seat, now);
            if (eff == SeatStatus.BOOKED || eff == SeatStatus.BLOCKED) {
                throw new RuntimeException("Ghế " + seat.getSeatCode() + " không khả dụng");
            }
            if (eff == SeatStatus.HELD && !userId.equals(seat.getHeldByUserId())) {
                throw new RuntimeException("Ghế " + seat.getSeatCode() + " đang được người khác giữ chỗ");
            }
            seat.setStatus(SeatStatus.HELD);
            seat.setHeldByUserId(userId);
            seat.setHoldExpiresAt(expiresAt);
        }
        seatRepository.saveAll(lockedSeats);

        return SeatHoldResponse.builder()
                .heldSeatIds(distinctIds)
                .holdExpiresAt(expiresAt)
                .remainingSeconds(Math.max(0, Duration.between(now, expiresAt).getSeconds()))
                .build();
    }

    @Transactional
    public void releaseUserHolds(Long eventId, Long userId, List<Long> seatIds) {
        List<Seat> held = seatRepository.findByEventIdAndHeldByUserIdAndStatus(eventId, userId, SeatStatus.HELD);
        for (Seat s : held) {
            if (s.getHoldOrderCode() == null && (seatIds == null || seatIds.isEmpty() || seatIds.contains(s.getId()))) {
                s.setStatus(SeatStatus.AVAILABLE);
                s.setHeldByUserId(null);
                s.setHoldExpiresAt(null);
            }
        }
        seatRepository.saveAll(held);
    }

    @Transactional
    public List<SeatDto> updateSeatBlockStatus(Long eventId, Long actorId, List<Long> seatIds, boolean blocked) {
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new RuntimeException("Sự kiện không tồn tại"));
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new AccessDeniedException("Không tìm thấy người dùng"));
        boolean isAdmin = actor.getRole() != null && "ROLE_ADMIN".equals(actor.getRole().getName());
        if (!isAdmin && !event.getOrganizer().getId().equals(actorId)) {
            throw new AccessDeniedException("Bạn không có quyền chỉnh sửa sơ đồ ghế của sự kiện này");
        }

        List<Seat> locked = seatRepository.findAllByIdInForUpdate(seatIds);
        LocalDateTime now = LocalDateTime.now();
        int deltaCapacity = 0;

        for (Seat seat : locked) {
            if (!seat.getEvent().getId().equals(eventId)) {
                throw new RuntimeException("Ghế không thuộc sự kiện này");
            }
            SeatStatus eff = resolveEffectiveSeatStatus(seat, now);
            if (eff == SeatStatus.BOOKED || eff == SeatStatus.HELD) {
                throw new RuntimeException("Không thể khóa ghế " + seat.getSeatCode() + " đang có người giữ hoặc đã đặt");
            }
            if (blocked && eff != SeatStatus.BLOCKED) {
                seat.setStatus(SeatStatus.BLOCKED);
                deltaCapacity--;
            } else if (!blocked && eff == SeatStatus.BLOCKED) {
                seat.setStatus(SeatStatus.AVAILABLE);
                deltaCapacity++;
            }
        }

        long activeConfirmed = registrationRepository.countActiveByEventId(eventId, now);
        int newCapacity = event.getMaxAttendees() + deltaCapacity;
        if (newCapacity < activeConfirmed) {
            throw new RuntimeException("Không thể khóa thêm ghế vì sức chứa còn lại nhỏ hơn số vé đã đăng ký");
        }
        event.setMaxAttendees(Math.max(1, newCapacity));
        seatRepository.saveAll(locked);
        eventRepository.save(event);

        return locked.stream().map(s -> toSeatDto(s, actorId)).collect(Collectors.toList());
    }

    @Scheduled(fixedRate = 30000)
    @Transactional
    public void releaseExpiredSeatHoldsScheduled() {
        releaseExpiredSeatHoldsInternal();
    }

    private void releaseExpiredSeatHoldsInternal() {
        LocalDateTime now = LocalDateTime.now();
        List<Seat> expired = seatRepository.findExpiredHeldSeats(now);
        if (expired.isEmpty()) return;
        for (Seat s : expired) {
            if (s.getHoldOrderCode() == null && !Boolean.TRUE.equals(s.getIsBooked())) {
                s.setStatus(SeatStatus.AVAILABLE);
                s.setHeldByUserId(null);
                s.setHoldExpiresAt(null);
            }
        }
        seatRepository.saveAll(expired);
    }
}
