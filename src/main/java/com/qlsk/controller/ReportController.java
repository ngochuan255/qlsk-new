package com.qlsk.controller;

import com.qlsk.dto.ReportDtos.*;
import com.qlsk.security.UserPrincipal;
import com.qlsk.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    @GetMapping("/event/{eventId}/attendance")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<AttendanceReportDto> getAttendanceReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long eventId) {
        return ResponseEntity.ok(reportService.getAttendanceReport(eventId, principal.getId()));
    }

    @GetMapping("/event/{eventId}/financial")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<FinancialReportDto> getFinancialReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long eventId) {
        return ResponseEntity.ok(reportService.getFinancialReport(eventId, principal.getId()));
    }

    @GetMapping("/event/{eventId}/feedback")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<FeedbackSummaryDto> getFeedbackReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long eventId) {
        return ResponseEntity.ok(reportService.getFeedbackReport(eventId, principal.getId()));
    }

    @GetMapping("/admin/dashboard")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DashboardSummaryDto> getAdminDashboard() {
        return ResponseEntity.ok(reportService.getAdminDashboardSummary());
    }

    @GetMapping("/admin/charts")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<AdminChartReportDto> getAdminCharts() {
        return ResponseEntity.ok(reportService.getAdminChartData());
    }
}
