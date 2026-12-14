package com.qlsk.service;

import com.qlsk.dto.EventDtos.*;
import com.qlsk.entity.*;
import com.qlsk.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EventService {

    @PersistenceContext
    private final EntityManager entityManager;

    private final EventRepository eventRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final SeatRepository seatRepository;
    private final RegistrationRepository registrationRepository;
    private final CheckInRepository checkInRepository;
    private final FeedbackRepository feedbackRepository;
    private final ExpenseRepository expenseRepository;
    private final SeatMapService seatMapService;

    @Transactional
    public EventResponseDto createEvent(Long organizerId, EventCreateRequest request) {
        if (request.getEndTime().isBefore(request.getStartTime())) {
            throw new RuntimeException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }

        User organizer = userRepository.findById(organizerId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ban tổ chức"));

        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy danh mục"));

        Event event = Event.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .category(category)
                .organizer(organizer)
                .startTime(request.getStartTime())
                .endTime(request.getEndTime())
                .location(request.getLocation())
                .maxAttendees(request.getMaxAttendees())
                .estimatedBudget(request.getEstimatedBudget())
                .bannerUrl(request.getBannerUrl())
                .hasSeatMap(Boolean.TRUE.equals(request.getHasSeatMap()))
                .seatRows(request.getSeatRows() != null ? request.getSeatRows() : 0)
                .seatCols(request.getSeatCols() != null ? request.getSeatCols() : 0)
                .status(EventStatus.DRAFT)
                .build();

        Event savedEvent = eventRepository.save(event);

        seatMapService.applyEventSeatingAndTiers(
                savedEvent,
                request.getHasSeatMap(),
                request.getSeatRows(),
                request.getSeatCols(),
                request.getSeatMapMode(),
                request.getMaxTicketsPerUser(),
                request.getTicketTypes(),
                request.getSeatMapConfig(),
                false
        );
        savedEvent = eventRepository.save(savedEvent);

        return toDto(savedEvent);
    }

    @Transactional
    public EventResponseDto approveEvent(Long eventId, Long adminId) {
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện"));
        assertCanModify(event);

        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy quản trị viên"));

        event.setStatus(EventStatus.OPEN_FOR_REGISTRATION);
        event.setApprovedBy(admin);
        event.setApprovedAt(LocalDateTime.now());

        return toDto(eventRepository.save(event));
    }

    @Transactional
    public EventResponseDto updateEventStatus(Long eventId, EventStatus newStatus, Long actorId) {
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện"));
        assertCanManage(event, actorId);
        assertCanModify(event);

        event.setStatus(newStatus);
        return toDto(eventRepository.save(event));
    }

    @Transactional(readOnly = true)
    public List<EventResponseDto> searchEvents(String keyword, Long categoryId, EventStatus status, LocalDateTime start, LocalDateTime end) {
        return eventRepository.searchEvents(keyword, categoryId, status, start, end).stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<EventResponseDto> getEventsByOrganizer(Long organizerId) {
        return eventRepository.findByOrganizerIdOrderByCreatedAtDesc(organizerId).stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<EventResponseDto> getAllEventsForAdmin() {
        return eventRepository.findAll().stream()
                .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public EventResponseDto getEventById(Long eventId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện với ID: " + eventId));
        return toDto(event);
    }

    @Transactional(readOnly = true)
    public List<SeatDto> getEventSeats(Long eventId) {
        return seatRepository.findByEventIdOrderBySeatRowAscSeatColAsc(eventId).stream()
                .map(seat -> seatMapService.toSeatDto(seat, null))
                .collect(Collectors.toList());
    }

    /**
     * Automatic lifecycle state transitions based on time
     */
    @Scheduled(fixedRate = 60000) // Every 1 minute
    @Transactional
    public void updateEventLifecycle() {
        LocalDateTime now = LocalDateTime.now();
        List<Event> openEvents = new java.util.ArrayList<>();
        openEvents.addAll(eventRepository.findByStatusOrderByStartTimeAsc(EventStatus.OPEN_FOR_REGISTRATION));
        openEvents.addAll(eventRepository.findByStatusOrderByStartTimeAsc(EventStatus.FULL));
        for (Event event : openEvents) {
            if (now.isAfter(event.getStartTime()) && now.isBefore(event.getEndTime())) {
                event.setStatus(EventStatus.ONGOING);
                eventRepository.save(event);
            }
        }

        List<Event> ongoingEvents = eventRepository.findByStatusOrderByStartTimeAsc(EventStatus.ONGOING);
        for (Event event : ongoingEvents) {
            if (now.isAfter(event.getEndTime())) {
                event.setStatus(EventStatus.COMPLETED);
                eventRepository.save(event);
            }
        }
    }

    @Transactional
    public EventResponseDto updateEvent(Long eventId, EventUpdateRequest request, Long actorId) {
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện với ID: " + eventId));

        assertCanManage(event, actorId);
        assertCanModify(event);
        if (request.getMaxAttendees() != null && request.getSeatMapConfig() == null && request.getTicketTypes() == null) {
            throw new RuntimeException("Không thể thay đổi số lượng người tham gia tối đa khi sửa sự kiện");
        }
        LocalDateTime start = request.getStartTime() != null ? request.getStartTime() : event.getStartTime();
        LocalDateTime end = request.getEndTime() != null ? request.getEndTime() : event.getEndTime();
        if (!start.isAfter(LocalDateTime.now())) {
            throw new RuntimeException("Thời gian bắt đầu sự kiện phải ở trong tương lai");
        }
        if (!end.isAfter(start)) {
            throw new RuntimeException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }

        if (request.getTitle() != null && !request.getTitle().trim().isEmpty()) {
            event.setTitle(request.getTitle().trim());
        }
        if (request.getDescription() != null) {
            event.setDescription(request.getDescription().trim());
        }
        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy danh mục"));
            event.setCategory(category);
        }
        if (request.getStartTime() != null) {
            event.setStartTime(request.getStartTime());
        }
        if (request.getEndTime() != null) {
            event.setEndTime(request.getEndTime());
        }
        if (request.getLocation() != null && !request.getLocation().trim().isEmpty()) {
            event.setLocation(request.getLocation().trim());
        }
        if (request.getEstimatedBudget() != null) {
            event.setEstimatedBudget(request.getEstimatedBudget());
        }
        if (request.getBannerUrl() != null) {
            event.setBannerUrl(request.getBannerUrl().trim());
        }
        if (request.getStatus() != null) {
            event.setStatus(request.getStatus());
        }

        boolean seatingOrTierEdited = request.getSeatMapConfig() != null
                || request.getTicketTypes() != null
                || request.getHasSeatMap() != null
                || request.getSeatRows() != null
                || request.getSeatCols() != null
                || request.getSeatMapMode() != null
                || request.getMaxTicketsPerUser() != null;

        if (seatingOrTierEdited) {
            Boolean effectiveSeatMap = request.getHasSeatMap() != null ? request.getHasSeatMap() : event.getHasSeatMap();
            Integer effectiveRows = request.getSeatRows() != null ? request.getSeatRows() : event.getSeatRows();
            Integer effectiveCols = request.getSeatCols() != null ? request.getSeatCols() : event.getSeatCols();
            SeatMapMode effectiveMode = request.getSeatMapMode() != null ? request.getSeatMapMode()
                    : (request.getSeatMapConfig() != null ? SeatMapMode.CUSTOM : null);

            seatMapService.applyEventSeatingAndTiers(
                    event,
                    effectiveSeatMap,
                    effectiveRows,
                    effectiveCols,
                    effectiveMode,
                    request.getMaxTicketsPerUser(),
                    request.getTicketTypes(),
                    request.getSeatMapConfig(),
                    true
            );
        }

        return toDto(eventRepository.save(event));
    }

    @Transactional
    public void deleteEvent(Long eventId) {
        deleteEvent(eventId, null);
    }

    @Transactional
    public void deleteEvent(Long eventId, Long actorId) {
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sự kiện với ID: " + eventId));
        // Internal account deletion may have loaded this entity from an older MySQL transaction snapshot.
        entityManager.refresh(event, LockModeType.PESSIMISTIC_WRITE);
        if (actorId != null) assertCanManage(event, actorId);
        assertCanModify(event);

        // 1. Xóa Check-in (phụ thuộc vào Registration và Event)
        entityManager.createNativeQuery(
            "DELETE FROM check_ins WHERE event_id = :id OR registration_id IN (SELECT id FROM registrations WHERE event_id = :id)"
        ).setParameter("id", eventId).executeUpdate();

        // 2. Xóa Đăng ký / Vé (phụ thuộc vào Seat, Order và Event)
        entityManager.createNativeQuery(
            "DELETE FROM registrations WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 2b. Xóa Đơn hàng vé (Ticket Orders)
        entityManager.createNativeQuery(
            "DELETE FROM ticket_orders WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 3. Xóa Chỗ ngồi (phụ thuộc vào Event, Section, TicketType)
        entityManager.createNativeQuery(
            "DELETE FROM seats WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 3b. Xóa Phân khu sân khấu
        entityManager.createNativeQuery(
            "DELETE FROM venue_sections WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 3c. Xóa Hạng mục vé
        entityManager.createNativeQuery(
            "DELETE FROM ticket_types WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 4. Xóa Đánh giá / Phản hồi (phụ thuộc vào Event)
        entityManager.createNativeQuery(
            "DELETE FROM feedbacks WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 5. Xóa Chi phí / Kinh phí (phụ thuộc vào Event)
        entityManager.createNativeQuery(
            "DELETE FROM expenses WHERE event_id = :id"
        ).setParameter("id", eventId).executeUpdate();

        // 6. Xóa chính Sự kiện
        entityManager.createNativeQuery(
            "DELETE FROM events WHERE id = :id"
        ).setParameter("id", eventId).executeUpdate();

        entityManager.flush();
        entityManager.clear();
    }

    private void assertCanManage(Event event, Long actorId) {
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new AccessDeniedException("Không tìm thấy người dùng"));
        boolean admin = actor.getRole() != null && "ROLE_ADMIN".equals(actor.getRole().getName());
        if (!admin && !event.getOrganizer().getId().equals(actorId)) {
            throw new AccessDeniedException("Bạn chỉ có thể sửa hoặc xóa sự kiện do mình tổ chức");
        }
    }

    private String modificationBlockedReason(Event event) {
        if (event.getStatus() == EventStatus.ONGOING || event.getStatus() == EventStatus.COMPLETED
                || !event.getStartTime().isAfter(LocalDateTime.now())) {
            return "Không thể sửa hoặc xóa sự kiện đã bắt đầu hoặc đã kết thúc";
        }
        if (Boolean.TRUE.equals(event.getHasRegistrationHistory())
                || registrationRepository.existsByEventId(event.getId())) {
            return "Không thể sửa hoặc xóa sự kiện đã có người đăng ký, kể cả đăng ký đã hủy";
        }
        return null;
    }

    private void assertCanModify(Event event) {
        String reason = modificationBlockedReason(event);
        if (reason != null) throw new RuntimeException(reason);
    }

    public EventResponseDto toDto(Event event) {
        long activeCount = registrationRepository.countActiveByEventId(event.getId(), LocalDateTime.now());
        int remaining = Math.max(0, event.getMaxAttendees() - (int) activeCount);
        String blockedReason = modificationBlockedReason(event);

        Double avgRating = feedbackRepository.getAverageRatingByEventId(event.getId());
        List<Feedback> feedbacks = feedbackRepository.findByEventIdOrderByCreatedAtDesc(event.getId());
        List<TicketTypeDto> tiers = seatMapService.getTicketTypeDtos(event.getId());

        BigDecimal minPrice = tiers.stream()
                .map(TicketTypeDto::getPrice)
                .filter(p -> p != null)
                .min(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);
        BigDecimal maxPrice = tiers.stream()
                .map(TicketTypeDto::getPrice)
                .filter(p -> p != null)
                .max(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);
        boolean isFreeEvent = tiers.isEmpty() || maxPrice.compareTo(BigDecimal.ZERO) == 0;

        String statusText = switch (event.getStatus()) {
            case DRAFT -> "Nháp";
            case APPROVED -> "Đã duyệt";
            case OPEN_FOR_REGISTRATION -> "Đang mở đăng ký";
            case FULL -> "Đã đủ chỗ";
            case ONGOING -> "Đang diễn ra";
            case COMPLETED -> "Đã kết thúc";
            case CANCELLED -> "Đã hủy";
        };

        return EventResponseDto.builder()
                .id(event.getId())
                .title(event.getTitle())
                .description(event.getDescription())
                .categoryId(event.getCategory().getId())
                .categoryName(event.getCategory().getName())
                .organizerId(event.getOrganizer().getId())
                .organizerName(event.getOrganizer().getFullName())
                .startTime(event.getStartTime())
                .endTime(event.getEndTime())
                .location(event.getLocation())
                .maxAttendees(event.getMaxAttendees())
                .registeredAttendees((int) activeCount)
                .canModify(blockedReason == null)
                .modificationBlockedReason(blockedReason)
                .remainingSeats(remaining)
                .estimatedBudget(event.getEstimatedBudget())
                .status(event.getStatus())
                .statusText(statusText)
                .bannerUrl(event.getBannerUrl())
                .hasSeatMap(event.getHasSeatMap())
                .seatRows(event.getSeatRows())
                .seatCols(event.getSeatCols())
                .seatMapMode(event.getSeatMapMode() != null ? event.getSeatMapMode()
                        : (Boolean.TRUE.equals(event.getHasSeatMap()) ? SeatMapMode.GRID : SeatMapMode.NONE))
                .maxTicketsPerUser(seatMapService.resolveMaxTicketsPerUser(event))
                .minTicketPrice(minPrice)
                .maxTicketPrice(maxPrice)
                .isFreeEvent(isFreeEvent)
                .ticketTypes(tiers)
                .averageRating(avgRating != null ? Math.round(avgRating * 10.0) / 10.0 : 0.0)
                .feedbackCount(feedbacks.size())
                .createdAt(event.getCreatedAt())
                .build();
    }
}
