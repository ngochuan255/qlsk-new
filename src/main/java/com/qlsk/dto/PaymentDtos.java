package com.qlsk.dto;

import com.qlsk.entity.PaymentMethod;
import com.qlsk.entity.PaymentStatus;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public class PaymentDtos {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class StandingItemRequest {
        @NotNull
        private Long sectionId;
        private Long ticketTypeId;
        @NotNull
        @Min(1)
        private Integer quantity;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TierItemRequest {
        @NotNull
        private Long ticketTypeId;
        @NotNull
        @Min(1)
        private Integer quantity;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CheckoutOrderRequest {
        @NotNull(message = "ID sự kiện không được để trống")
        private Long eventId;
        private List<Long> seatIds;
        private List<StandingItemRequest> standingItems;
        private List<TierItemRequest> tierItems;
        private PaymentMethod paymentMethod;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatHoldRequest {
        @NotNull(message = "Danh sách ghế không được để trống")
        private List<Long> seatIds;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatHoldResponse {
        private List<Long> heldSeatIds;
        private LocalDateTime holdExpiresAt;
        private long remainingSeconds;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class OrderResponseDto {
        private Long orderId;
        private String orderCode;
        private Long eventId;
        private String eventTitle;
        private BigDecimal totalAmount;
        private Integer totalQuantity;
        private PaymentMethod paymentMethod;
        private PaymentStatus paymentStatus;
        private LocalDateTime expiresAt;
        private long remainingSeconds;
        private LocalDateTime paidAt;
        private String sepayQrUrl;
        private String sepayBankCode;
        private String sepayAccountNumber;
        private String sepayAccountName;
        private String sepayTransferContent;
        private String vnpayPaymentUrl;
        private Boolean sandboxEnabled;
        private List<RegistrationDtos.TicketDto> tickets;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SePayWebhookPayload {
        private Long id;
        private String gateway;
        private String transactionDate;
        private String accountNumber;
        private String code;
        private String content;
        private String transferType;
        private BigDecimal transferAmount;
        private BigDecimal accumulated;
        private String subAccount;
        private String referenceCode;
        private String description;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VnPaySandboxSignRequest {
        @NotNull
        private String orderCode;
        @NotNull
        private Long amount;
        private String responseCode;
    }
}
