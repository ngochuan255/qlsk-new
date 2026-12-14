package com.qlsk.controller;

import com.qlsk.dto.EventDtos.*;
import com.qlsk.dto.PaymentDtos.*;
import com.qlsk.entity.EventStatus;
import com.qlsk.security.UserPrincipal;
import com.qlsk.service.EventService;
import com.qlsk.service.SeatMapService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class EventController {

    private final EventService eventService;
    private final SeatMapService seatMapService;

    // Public endpoints
    @GetMapping("/events/public")
    public ResponseEntity<List<EventResponseDto>> searchEvents(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) EventStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate) {
        return ResponseEntity.ok(eventService.searchEvents(keyword, categoryId, status, startDate, endDate));
    }

    @GetMapping("/events/public/{id}")
    public ResponseEntity<EventResponseDto> getEventDetail(@PathVariable Long id) {
        return ResponseEntity.ok(eventService.getEventById(id));
    }

    @GetMapping("/events/public/{id}/seats")
    public ResponseEntity<List<SeatDto>> getEventSeats(@PathVariable Long id) {
        return ResponseEntity.ok(eventService.getEventSeats(id));
    }

    @GetMapping("/events/public/{id}/seatmap")
    public ResponseEntity<SeatMapResponseDto> getEventSeatMap(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(seatMapService.getSeatMap(id, userId));
    }

    @GetMapping("/events/public/{id}/ticket-types")
    public ResponseEntity<List<TicketTypeDto>> getEventTicketTypes(@PathVariable Long id) {
        return ResponseEntity.ok(seatMapService.getTicketTypeDtos(id));
    }

    @PostMapping("/events/{id}/seat-holds")
    public ResponseEntity<SeatHoldResponse> holdSeats(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SeatHoldRequest request) {
        return ResponseEntity.ok(seatMapService.holdSeats(id, principal.getId(), request.getSeatIds()));
    }

    @DeleteMapping("/events/{id}/seat-holds")
    public ResponseEntity<Map<String, String>> releaseSeatHolds(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        seatMapService.releaseUserHolds(id, principal.getId(), null);
        return ResponseEntity.ok(Map.of("message", "Đã nhả giữ ghế thành công"));
    }

    @PatchMapping("/organizer/events/{id}/seats/block")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<List<SeatDto>> blockOrUnblockSeats(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SeatBlockRequest request) {
        return ResponseEntity.ok(seatMapService.updateSeatBlockStatus(id, principal.getId(), request.getSeatIds(), Boolean.TRUE.equals(request.getBlocked())));
    }

    // Organizer endpoints
    @PostMapping("/organizer/events")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<EventResponseDto> createEvent(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody EventCreateRequest request) {
        return ResponseEntity.ok(eventService.createEvent(principal.getId(), request));
    }

    @GetMapping("/organizer/events/my")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<List<EventResponseDto>> getMyEvents(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(eventService.getEventsByOrganizer(principal.getId()));
    }

    @PatchMapping("/organizer/events/{id}/status")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<EventResponseDto> updateStatus(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, String> body) {
        EventStatus newStatus = EventStatus.valueOf(body.get("status"));
        return ResponseEntity.ok(eventService.updateEventStatus(id, newStatus, principal.getId()));
    }

    // Admin endpoints
    @GetMapping("/admin/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<EventResponseDto>> getAllEventsForAdmin() {
        return ResponseEntity.ok(eventService.getAllEventsForAdmin());
    }

    @PatchMapping("/admin/events/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventResponseDto> approveEvent(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(eventService.approveEvent(id, principal.getId()));
    }

    @PutMapping({"/admin/events/{id}", "/organizer/events/{id}"})
    @PreAuthorize("hasAnyRole('ADMIN', 'ORGANIZER')")
    public ResponseEntity<EventResponseDto> updateEvent(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody EventUpdateRequest request) {
        return ResponseEntity.ok(eventService.updateEvent(id, request, principal.getId()));
    }

    @DeleteMapping({"/admin/events/{id}", "/organizer/events/{id}"})
    @PreAuthorize("hasAnyRole('ADMIN', 'ORGANIZER')")
    public ResponseEntity<Map<String, String>> deleteEvent(@PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        eventService.deleteEvent(id, principal.getId());
        return ResponseEntity.ok(Map.of("message", "Đã xóa sự kiện thành công"));
    }
}
