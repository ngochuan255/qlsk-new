package com.qlsk;

import com.fasterxml.jackson.databind.JsonNode;
import com.qlsk.entity.*;
import com.qlsk.util.VnPayUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class CustomSeatMapAndPaymentIntegrationTest extends IntegrationTestSupport {

    @Autowired
    private com.qlsk.repository.TicketTypeRepository ticketTypeRepository;

    @Autowired
    private com.qlsk.repository.VenueSectionRepository venueSectionRepository;

    @Autowired
    private com.qlsk.repository.TicketOrderRepository ticketOrderRepository;

    @Value("${app.sepay.webhook-api-key}")
    private String sepayWebhookKey;

    @Value("${app.vnpay.hash-secret}")
    private String vnpaySecret;

    @Test
    void customSeatMapCreationHoldSepayWebhookAndVnpayCallbackWorkEndToEnd() throws Exception {
        // 1. Organizer creates a custom seatmap event with 3 tiers: VVIP (500k), CAT1 (250k), GA (150k)
        Map<String, Object> createBody = new LinkedHashMap<>();
        createBody.put("title", "Concert Custom SeatMap");
        createBody.put("categoryId", category.getId());
        createBody.put("startTime", LocalDateTime.now().plusDays(4).toString());
        createBody.put("endTime", LocalDateTime.now().plusDays(4).plusHours(3).toString());
        createBody.put("location", "San van dong QLSK");
        createBody.put("maxAttendees", 1);
        createBody.put("hasSeatMap", true);
        createBody.put("seatMapMode", "CUSTOM");
        createBody.put("maxTicketsPerUser", 6);

        createBody.put("ticketTypes", List.of(
                Map.of("code", "VVIP", "name", "VVIP", "price", 500000, "isFree", false, "color", "#f59e0b", "quota", 0, "minQtyPerOrder", 1, "maxQtyPerOrder", 6),
                Map.of("code", "CAT1", "name", "CAT 1", "price", 250000, "isFree", false, "color", "#3b82f6", "quota", 0, "minQtyPerOrder", 1, "maxQtyPerOrder", 6),
                Map.of("code", "GA", "name", "GA Standing", "price", 150000, "isFree", false, "color", "#2dc275", "quota", 0, "minQtyPerOrder", 1, "maxQtyPerOrder", 6)
        ));

        List<Map<String, Object>> customSeats = List.of(
                Map.of("seatCode", "VIP-A1", "rowLabel", "A", "seatLabel", "1", "seatRow", 1, "seatCol", 1, "posX", 200.0, "posY", 220.0, "ticketTypeCode", "VVIP", "status", "AVAILABLE"),
                Map.of("seatCode", "VIP-A2", "rowLabel", "A", "seatLabel", "2", "seatRow", 1, "seatCol", 2, "posX", 240.0, "posY", 220.0, "ticketTypeCode", "VVIP", "status", "AVAILABLE"),
                Map.of("seatCode", "VIP-A3", "rowLabel", "A", "seatLabel", "3", "seatRow", 1, "seatCol", 3, "posX", 280.0, "posY", 220.0, "ticketTypeCode", "VVIP", "status", "BLOCKED"),
                Map.of("seatCode", "C1-B1", "rowLabel", "B", "seatLabel", "1", "seatRow", 2, "seatCol", 1, "posX", 200.0, "posY", 270.0, "ticketTypeCode", "CAT1", "status", "AVAILABLE"),
                Map.of("seatCode", "C1-B2", "rowLabel", "B", "seatLabel", "2", "seatRow", 2, "seatCol", 2, "posX", 240.0, "posY", 270.0, "ticketTypeCode", "CAT1", "status", "AVAILABLE")
        );

        createBody.put("seatMapConfig", Map.of(
                "viewportWidth", 1200.0,
                "viewportHeight", 800.0,
                "sections", List.of(
                        Map.of("code", "STAGE", "name", "San khau chinh", "sectionType", "STAGE", "shapeType", "STAGE_T", "posX", 300.0, "posY", 40.0, "width", 500.0, "height", 120.0),
                        Map.of("code", "ZONE_SEATED", "name", "Khan dai ngoi", "sectionType", "SEATED", "ticketTypeCode", "VVIP", "posX", 160.0, "posY", 190.0, "width", 300.0, "height", 150.0, "seats", customSeats),
                        Map.of("code", "ZONE_GA", "name", "FanZone Dung", "sectionType", "STANDING", "ticketTypeCode", "GA", "posX", 520.0, "posY", 200.0, "width", 260.0, "height", 140.0, "capacity", 10)
                )
        ));

        JsonNode created = request(organizer, post("/api/organizer/events"), createBody, 200);
        long customEventId = created.path("id").asLong();
        // 4 AVAILABLE seats (1 BLOCKED excluded) + 10 GA standing capacity = 14
        assertThat(created.path("maxAttendees").asInt()).isEqualTo(14);
        assertThat(created.path("seatMapMode").asText()).isEqualTo("CUSTOM");
        assertThat(created.path("maxTicketsPerUser").asInt()).isEqualTo(6);

        request(admin, patch("/api/admin/events/" + customEventId + "/approve"), null, 200);

        // 2. Public seatmap endpoint exposes full topology
        JsonNode mapJson = request(null, get("/api/events/public/" + customEventId + "/seatmap"), null, 200);
        assertThat(mapJson.path("ticketTypes").size()).isEqualTo(3);
        assertThat(mapJson.path("sections").size()).isEqualTo(3);
        assertThat(mapJson.path("seats").size()).isEqualTo(5);

        List<Seat> dbSeats = seats.findByEventIdOrderBySeatRowAscSeatColAsc(customEventId);
        Long vipA1 = dbSeats.stream().filter(s -> "VIP-A1".equals(s.getSeatCode())).findFirst().orElseThrow().getId();
        Long vipA2 = dbSeats.stream().filter(s -> "VIP-A2".equals(s.getSeatCode())).findFirst().orElseThrow().getId();
        Long c1B1 = dbSeats.stream().filter(s -> "C1-B1".equals(s.getSeatCode())).findFirst().orElseThrow().getId();
        VenueSection gaSection = venueSectionRepository.findByEventIdOrderBySortOrderAscIdAsc(customEventId).stream()
                .filter(s -> s.getSectionType() == SectionType.STANDING).findFirst().orElseThrow();

        // 3. Seat Hold concurrency check
        request(attendee, post("/api/events/" + customEventId + "/seat-holds"), Map.of("seatIds", List.of(vipA1, vipA2)), 200);
        request(otherAttendee, post("/api/events/" + customEventId + "/seat-holds"), Map.of("seatIds", List.of(vipA1)), 400);

        // 4. Attendee checks out 2 seated tickets (VIP-A1 + VIP-A2 = 1,000,000) + 1 GA Standing (150,000) = 1,150,000 via SePay
        JsonNode sepayOrder = request(attendee, post("/api/orders/checkout"), Map.of(
                "eventId", customEventId,
                "seatIds", List.of(vipA1, vipA2),
                "standingItems", List.of(Map.of("sectionId", gaSection.getId(), "quantity", 1)),
                "paymentMethod", "SEPAY"
        ), 200);

        String sepayOrderCode = sepayOrder.path("orderCode").asText();
        assertThat(sepayOrder.path("paymentStatus").asText()).isEqualTo("PENDING");
        assertThat(sepayOrder.path("totalAmount").asLong()).isEqualTo(1150000L);
        assertThat(sepayOrder.path("totalQuantity").asInt()).isEqualTo(3);
        assertThat(sepayOrder.path("sepayQrUrl").asText()).contains(sepayOrderCode);

        // Wrong webhook API key must be rejected (403 via AccessDeniedException)
        mvc.perform(post("/api/payments/sepay/webhook")
                        .header("Authorization", "Apikey wrong_key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("id", 1, "transferType", "in", "transferAmount", 1150000, "content", sepayOrderCode))))
                .andExpect(status().isForbidden());

        // Valid SePay webhook confirms order & issues 3 QR tickets
        mvc.perform(post("/api/payments/sepay/webhook")
                        .header("Authorization", "Apikey " + sepayWebhookKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of(
                                "id", 99001,
                                "transferType", "in",
                                "transferAmount", 1150000,
                                "content", "CK " + sepayOrderCode,
                                "referenceCode", "FT261214999"
                        ))))
                .andExpect(status().isOk());

        JsonNode paidSepayOrder = request(attendee, get("/api/orders/" + sepayOrderCode), null, 200);
        assertThat(paidSepayOrder.path("paymentStatus").asText()).isEqualTo("PAID");
        assertThat(paidSepayOrder.path("tickets").size()).isEqualTo(3);
        assertThat(paidSepayOrder.path("tickets").get(0).path("status").asText()).isEqualTo("CONFIRMED");
        assertThat(paidSepayOrder.path("tickets").get(0).path("qrCodeImageBase64").asText()).isNotBlank();

        // 5. OtherAttendee checks out C1-B1 (250,000) via VNPay & verifies HMAC-SHA512 callback
        JsonNode vnpayOrder = request(otherAttendee, post("/api/orders/checkout"), Map.of(
                "eventId", customEventId,
                "seatIds", List.of(c1B1),
                "paymentMethod", "VNPAY"
        ), 200);
        String vnpOrderCode = vnpayOrder.path("orderCode").asText();
        assertThat(vnpayOrder.path("vnpayPaymentUrl").asText()).contains("vnp_SecureHash=");

        // Tampered hash must be rejected
        mvc.perform(get("/api/payments/vnpay/return")
                        .param("vnp_TxnRef", vnpOrderCode)
                        .param("vnp_Amount", "25000000")
                        .param("vnp_ResponseCode", "00")
                        .param("vnp_SecureHash", "tampered"))
                .andExpect(status().isBadRequest());

        // Valid signed callback confirms order
        Map<String, String> vnpReturnParams = new LinkedHashMap<>();
        vnpReturnParams.put("vnp_TmnCode", "DEMOVNPAY");
        vnpReturnParams.put("vnp_Amount", "25000000");
        vnpReturnParams.put("vnp_ResponseCode", "00");
        vnpReturnParams.put("vnp_TransactionStatus", "00");
        vnpReturnParams.put("vnp_TransactionNo", "14550011");
        vnpReturnParams.put("vnp_TxnRef", vnpOrderCode);
        String signedUrl = VnPayUtil.buildPaymentUrl("http://localhost/cb", vnpReturnParams, vnpaySecret);
        String query = signedUrl.substring(signedUrl.indexOf('?') + 1);

        String vnpRespBody = mvc.perform(get("/api/payments/vnpay/return?" + query))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode vnpConfirmed = json.readTree(vnpRespBody);
        assertThat(vnpConfirmed.path("paymentStatus").asText()).isEqualTo("PAID");
        assertThat(vnpConfirmed.path("tickets").get(0).path("status").asText()).isEqualTo("CONFIRMED");

        // 6. Financial report includes ticket revenue (1,150,000 + 250,000 = 1,400,000)
        JsonNode finReport = request(organizer, get("/api/reports/event/" + customEventId + "/financial"), null, 200);
        assertThat(finReport.path("totalTicketRevenue").asLong()).isEqualTo(1400000L);

        // 7. Cancelling C1-B1 frees it for another attendee to re-book cleanly
        long regIdToCancel = vnpConfirmed.path("tickets").get(0).path("id").asLong();
        request(otherAttendee, post("/api/registrations/" + regIdToCancel + "/cancel"), null, 200);
        Seat freedSeat = seats.findById(c1B1).orElseThrow();
        assertThat(freedSeat.getStatus()).isEqualTo(SeatStatus.AVAILABLE);
        assertThat(freedSeat.getIsBooked()).isFalse();
    }

    @Test
    void legacyEventWithoutTicketTypesKeepsSingleTicketPerUserLimit() throws Exception {
        // Fixture `event` in IntegrationTestSupport has no ticketTypes -> maxTicketsPerUser defaults to 1
        request(attendee, post("/api/registrations"), Map.of("eventId", event.getId(), "seatId", seat.getId()), 200);
        Seat secondSeat = seats.saveAndFlush(Seat.builder().event(event).seatCode("A2").seatRow(1).seatCol(2)
                .seatType("STANDARD").status(SeatStatus.AVAILABLE).isBooked(false).build());
        request(attendee, post("/api/registrations"), Map.of("eventId", event.getId(), "seatId", secondSeat.getId()), 400);
    }
}
