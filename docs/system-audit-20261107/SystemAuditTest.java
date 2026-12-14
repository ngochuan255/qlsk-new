package com.qlsk;

import com.fasterxml.jackson.databind.JsonNode;
import com.qlsk.entity.*;
import com.qlsk.service.AuthService;
import com.qlsk.service.UserService;
import com.qlsk.dto.AuthDtos.LoginRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

/** Audit-only requirements tests. Compiled from docs, without changing application/test sources. */
class SystemAuditTest extends IntegrationTestSupport {
    @Autowired AuthService authService;
    @Autowired UserService userService;

    Map<String,Object> creation() {
        var body = new HashMap<String,Object>();
        body.put("title", "Audit event"); body.put("categoryId", category.getId());
        body.put("startTime", LocalDateTime.now().plusDays(4).toString());
        body.put("endTime", LocalDateTime.now().plusDays(4).plusHours(2).toString());
        body.put("location", "Audit room"); body.put("maxAttendees", 10);
        body.put("hasSeatMap", false); body.put("estimatedBudget", 1000000);
        return body;
    }
    @Test void AUD01_lockedAccountExistingJwtMustBeRejected() throws Exception {
        String jwt = authService.login(new LoginRequest(attendee.getUsername(), "Test123456")).getAccessToken();
        request(admin, patch("/api/admin/users/"+attendee.getId()+"/toggle-status"), null, 200);
        int status = mvc.perform(get("/api/users/profile").header("Authorization", "Bearer "+jwt)).andReturn().getResponse().getStatus();
        assertThat(status).as("Existing JWT of disabled account must be rejected").isIn(401,403);
    }
    @Test void AUD02_adminCreateMustValidateEmail() throws Exception {
        request(admin, post("/api/admin/users"), Map.of("username","audit_invalid_email","password","Audit123456","email","not-an-email","fullName","Audit"),400);
    }
    @Test void AUD03_adminUpdateMustValidateEmail() throws Exception {
        request(admin, put("/api/admin/users/"+attendee.getId()), Map.of("email","not-an-email"),400);
    }
    @Test void AUD04_profileMustValidatePhone() throws Exception {
        request(attendee, put("/api/users/profile"), Map.of("phone","abc<test>"),400);
    }
    @Test void AUD05_eventCreationMustRejectEqualTimes() throws Exception {
        var body=creation(); body.put("endTime",body.get("startTime"));
        request(organizer, post("/api/organizer/events"),body,400);
    }
    @Test void AUD06_eventCreationMustRejectNegativeBudget() throws Exception {
        var body=creation(); body.put("estimatedBudget",-1);
        request(organizer, post("/api/organizer/events"),body,400);
    }
    @Test void AUD07_eventUpdateMustRejectNegativeBudget() throws Exception {
        request(organizer, put("/api/organizer/events/"+event.getId()),Map.of("estimatedBudget",-1),400);
    }
    @Test void AUD08_alreadyApprovedEventCannotBeApprovedAgain() throws Exception {
        event.setStatus(EventStatus.DRAFT); events.saveAndFlush(event);
        request(admin, patch("/api/admin/events/"+event.getId()+"/approve"),null,200);
        request(admin, patch("/api/admin/events/"+event.getId()+"/approve"),null,400);
    }
    @Test void AUD09_organizerCannotPublishWithoutApproval() throws Exception {
        event.setStatus(EventStatus.DRAFT); event.setApprovedAt(null); event.setApprovedBy(null); events.saveAndFlush(event);
        request(organizer,patch("/api/organizer/events/"+event.getId()+"/status"),Map.of("status","OPEN_FOR_REGISTRATION"),400);
    }
    @Test void AUD10_updateCannotBypassApproval() throws Exception {
        event.setStatus(EventStatus.DRAFT); event.setApprovedAt(null); event.setApprovedBy(null); events.saveAndFlush(event);
        request(organizer,put("/api/organizer/events/"+event.getId()),Map.of("status","OPEN_FOR_REGISTRATION"),400);
    }
    @Test void AUD11_publicListMustHideDrafts() throws Exception {
        event.setStatus(EventStatus.DRAFT); events.saveAndFlush(event);
        JsonNode list=request(null,get("/api/events/public"),null,200);
        assertThat(list.findValuesAsText("id")).doesNotContain(event.getId().toString());
    }
    @Test void AUD12_publicDetailMustHideDrafts() throws Exception {
        event.setStatus(EventStatus.DRAFT); events.saveAndFlush(event);
        int s=mvc.perform(get("/api/events/public/"+event.getId())).andReturn().getResponse().getStatus();
        assertThat(s).isIn(400,403,404);
    }
    @Test void AUD13_publicDetailMustRejectCancelledEvent() throws Exception {
        event.setStatus(EventStatus.CANCELLED); events.saveAndFlush(event);
        int s=mvc.perform(get("/api/events/public/"+event.getId())).andReturn().getResponse().getStatus();
        assertThat(s).isIn(400,404);
    }
    @ParameterizedTest @ValueSource(strings={"attendance","financial","feedback"})
    void AUD14_otherOrganizerCannotReadEventReports(String report) throws Exception {
        request(otherOrganizer,get("/api/reports/event/"+event.getId()+"/"+report),null,403);
    }
    @Test void AUD15_otherOrganizerCannotReadExpenses() throws Exception {
        request(otherOrganizer,get("/api/organizer/expenses/event/"+event.getId()),null,403);
    }
    @Test void AUD16_otherOrganizerCannotDeleteExpense() throws Exception {
        JsonNode e=request(organizer,post("/api/organizer/expenses"),Map.of("eventId",event.getId(),"title","Audit expense","amount",100,"expenseDate","2026-11-07"),200);
        request(otherOrganizer,delete("/api/organizer/expenses/"+e.path("id").asLong()),null,403);
    }
    @Test void AUD17_completedTicketReadMustNotBreakFeedback() throws Exception {
        Registration r=registration(attendee);
        checkIns.saveAndFlush(CheckIn.builder().event(event).registration(r).checkedInBy(organizer).build());
        event.setStatus(EventStatus.COMPLETED);events.saveAndFlush(event);
        request(attendee,get("/api/registrations/my-tickets"),null,200);
        request(attendee,post("/api/feedbacks"),Map.of("eventId",event.getId(),"rating",5),200);
    }
    @Test void AUD18_missedOpenEventMustEventuallyComplete() {
        event.setStatus(EventStatus.OPEN_FOR_REGISTRATION);
        event.setStartTime(LocalDateTime.now().minusHours(3));event.setEndTime(LocalDateTime.now().minusHours(1));events.saveAndFlush(event);
        eventService.updateEventLifecycle();assertThat(event.getStatus()).isEqualTo(EventStatus.COMPLETED);
    }
    @Test void AUD19_attendanceRateMustNotExceed100AfterAdminCancellation() throws Exception {
        Registration a=registration(attendee),b=registration(otherAttendee);
        checkIns.saveAndFlush(CheckIn.builder().event(event).registration(a).checkedInBy(organizer).build());
        checkIns.saveAndFlush(CheckIn.builder().event(event).registration(b).checkedInBy(organizer).build());
        request(admin,post("/api/admin/registrations/"+a.getId()+"/cancel"),null,200);
        JsonNode report=request(admin,get("/api/reports/event/"+event.getId()+"/attendance"),null,200);
        assertThat(report.path("attendanceRate").asDouble()).isBetween(0.0,100.0);
    }
    @ParameterizedTest @ValueSource(ints={0,6,-1})
    void AUD20_feedbackRatingBoundaries(int rating) throws Exception {
        event.setStatus(EventStatus.COMPLETED);events.saveAndFlush(event);Registration r=registration(attendee);
        checkIns.saveAndFlush(CheckIn.builder().event(event).registration(r).checkedInBy(organizer).build());
        request(attendee,post("/api/feedbacks"),Map.of("eventId",event.getId(),"rating",rating),400);
    }
    @Test void AUD21_wrongEventQrMustBeRejected() throws Exception {
        Registration r=registration(attendee);
        Event other=events.saveAndFlush(Event.builder().title("Other").category(category).organizer(organizer).startTime(LocalDateTime.now().plusDays(1)).endTime(LocalDateTime.now().plusDays(1).plusHours(1)).location("Other").status(EventStatus.OPEN_FOR_REGISTRATION).build());
        request(organizer,post("/api/organizer/check-in"),Map.of("eventId",other.getId(),"qrCodeToken",r.getQrCodeToken()),400);
        assertThat(checkIns.existsByRegistrationId(r.getId())).isFalse();
    }
    @ParameterizedTest @ValueSource(strings={"","   ","DOES-NOT-EXIST"})
    void AUD22_invalidQrMustNotWrite(String token) throws Exception {
        long before=checkIns.count();
        request(organizer,post("/api/organizer/check-in"),Map.of("eventId",event.getId(),"qrCodeToken",token),400);
        assertThat(checkIns.count()).isEqualTo(before);
    }
    @Test void AUD23_qrWhitespaceIsTrimmed() throws Exception {
        Registration r=registration(attendee);
        request(organizer,post("/api/organizer/check-in"),Map.of("eventId",event.getId(),"qrCodeToken","  "+r.getQrCodeToken()+"  "),200);
    }
    @Test void AUD24_ticketsMustBeScopedToCurrentAccount() throws Exception {
        registration(attendee);registration(otherAttendee);
        JsonNode tickets=request(attendee,get("/api/registrations/my-tickets"),null,200);
        assertThat(tickets.size()).isEqualTo(1);assertThat(tickets.get(0).path("userId").asLong()).isEqualTo(attendee.getId());
    }
    @Test void AUD25_cancelledTicketMustNotContainQrImage() throws Exception {
        Registration r=registration(attendee);r.setStatus(RegistrationStatus.CANCELLED);registrations.saveAndFlush(r);
        JsonNode tickets=request(attendee,get("/api/registrations/my-tickets"),null,200);
        assertThat(tickets.get(0).path("qrCodeImageBase64").isNull()).isTrue();
    }
    @Test void AUD26_categoryNameMustNotBeBlank() throws Exception {
        request(admin,post("/api/categories"),Map.of("name","   "),400);
    }
    @Test void AUD27_categoryInUseCannotBeDeleted() throws Exception {
        request(admin,delete("/api/categories/"+category.getId()),null,400);
        assertThat(categories.existsById(category.getId())).isTrue();
    }
    @Test void AUD28_adminCannotRemoveOwnAdminRole() throws Exception {
        request(admin,patch("/api/admin/users/"+admin.getId()+"/role"),Map.of("role","ROLE_ATTENDEE"),400);
    }
    @Test void AUD29_adminCannotRegisterForEvents() throws Exception {
        request(admin,post("/api/registrations"),Map.of("eventId",event.getId()),400);
    }
    @Test void AUD30_foreignSeatMustBeRejected() throws Exception {
        Event other=events.saveAndFlush(Event.builder().title("Other seats").category(category).organizer(organizer).startTime(LocalDateTime.now().plusDays(1)).endTime(LocalDateTime.now().plusDays(1).plusHours(1)).location("Other").status(EventStatus.OPEN_FOR_REGISTRATION).build());
        Seat foreign=seats.saveAndFlush(Seat.builder().event(other).seatCode("A1").seatRow(1).seatCol(1).isBooked(false).build());
        request(attendee,post("/api/registrations"),Map.of("eventId",event.getId(),"seatId",foreign.getId()),400);
        assertThat(foreign.getIsBooked()).isFalse();
    }
    @Test void AUD31_positiveBudgetAndTotalsRemainExact() throws Exception {
        request(organizer,post("/api/organizer/expenses"),Map.of("eventId",event.getId(),"title","Decimal expense","amount",new BigDecimal("100.25"),"expenseDate","2026-11-07"),200);
        JsonNode f=request(organizer,get("/api/reports/event/"+event.getId()+"/financial"),null,200);
        assertThat(f.path("remainingBudget").decimalValue()).isEqualByComparingTo("999899.75");
    }
    @Test void AUD32_authenticatedUploadMustRejectSvgActiveContent() throws Exception {
        // Harmless SVG used to validate the advertised raster image allowlist. Always clean up.
        var r=mvc.perform(multipart("/api/upload").file(new MockMultipartFile("file","audit.svg","image/svg+xml","<svg xmlns='http://www.w3.org/2000/svg'><text>audit</text></svg>".getBytes()))).andReturn().getResponse();
        if(r.getStatus()==200){var body=json.readTree(r.getContentAsString());java.nio.file.Files.deleteIfExists(java.nio.file.Path.of("."+body.path("url").asText()));}
        assertThat(r.getStatus()).isEqualTo(400);
    }
    @Test void AUD33_restartMustNotResetExistingAdminPassword() throws Exception {
        userService.updateProfile(users.findByUsername("admin").orElseThrow().getId(),null,null,"123456","AuditChanged123");
        var app=new org.springframework.beans.factory.annotation.AutowiredAnnotationBeanPostProcessor();
        // Use the actual initializer bean through the Spring context, on rolled-back H2 only.
        initializer.run();
        assertThat(encoder.matches("AuditChanged123",users.findByUsername("admin").orElseThrow().getPassword())).isTrue();
    }
    @Autowired com.qlsk.config.DataInitializer initializer;

    @Test void AUD34_generatedQrDecodesToTheExactToken() throws Exception {
        JsonNode t=ticket(attendee,seat.getId());
        byte[] png=Base64.getDecoder().decode(t.path("qrCodeImageBase64").asText().split(",",2)[1]);
        var img=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(png));
        var bitmap=new com.google.zxing.BinaryBitmap(new com.google.zxing.common.HybridBinarizer(new com.google.zxing.client.j2se.BufferedImageLuminanceSource(img)));
        assertThat(new com.google.zxing.MultiFormatReader().decode(bitmap).getText()).isEqualTo(t.path("qrCodeToken").asText());
    }
    @Test void AUD35_twoRegistrationsReceiveDifferentQrTokens() throws Exception {
        Seat second=seats.saveAndFlush(Seat.builder().event(event).seatCode("A2").seatRow(1).seatCol(2).seatType("STANDARD").isBooked(false).build());
        JsonNode first=ticket(attendee,seat.getId()),other=ticket(otherAttendee,second.getId());
        assertThat(first.path("qrCodeToken").asText()).isNotEqualTo(other.path("qrCodeToken").asText());
        assertThat(first.path("registrationCode").asText()).isNotEqualTo(other.path("registrationCode").asText());
    }
    @Test void AUD36_feedbackSummaryCalculatesAverageAndDistribution() throws Exception {
        event.setStatus(EventStatus.COMPLETED);events.saveAndFlush(event);
        for(User u:List.of(attendee,otherAttendee)){
            Registration r=registration(u);checkIns.saveAndFlush(CheckIn.builder().event(event).registration(r).checkedInBy(organizer).build());
            request(u,post("/api/feedbacks"),Map.of("eventId",event.getId(),"rating",u==attendee?1:5),200);
        }
        JsonNode report=request(organizer,get("/api/reports/event/"+event.getId()+"/feedback"),null,200);
        assertThat(report.path("averageRating").asDouble()).isEqualTo(3.0);
        assertThat(report.path("totalReviews").asInt()).isEqualTo(2);
        assertThat(report.path("ratingDistribution").path("1").asInt()).isEqualTo(1);
        assertThat(report.path("ratingDistribution").path("5").asInt()).isEqualTo(1);
    }
}
