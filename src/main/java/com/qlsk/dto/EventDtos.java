package com.qlsk.dto;

import com.qlsk.entity.EventStatus;
import com.qlsk.entity.SeatMapMode;
import com.qlsk.entity.SeatStatus;
import com.qlsk.entity.SectionType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public class EventDtos {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketTypeInputDto {
        private Long id;
        private String code;
        private String name;
        private BigDecimal price;
        private BigDecimal originalPrice;
        private Boolean isFree;
        private String color;
        private Integer quota;
        private Integer minQtyPerOrder;
        private Integer maxQtyPerOrder;
        private LocalDateTime saleStartTime;
        private LocalDateTime saleEndTime;
        private String description;
        private Integer sortOrder;
        private Boolean isActive;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketTypeDto {
        private Long id;
        private String code;
        private String name;
        private BigDecimal price;
        private BigDecimal originalPrice;
        private Boolean isFree;
        private String color;
        private Integer quota;
        private Integer soldCount;
        private Integer remainingQuota;
        private Integer minQtyPerOrder;
        private Integer maxQtyPerOrder;
        private LocalDateTime saleStartTime;
        private LocalDateTime saleEndTime;
        private String description;
        private Integer sortOrder;
        private Boolean isActive;
        private String status; // BOOK_NOW, SOLD_OUT, UPCOMING, ENDED
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CustomSeatInputDto {
        private String seatCode;
        private String rowLabel;
        private String seatLabel;
        private Integer seatRow;
        private Integer seatCol;
        private Double posX;
        private Double posY;
        private Double radius;
        private Double angle;
        private String ticketTypeCode;
        private Long ticketTypeId;
        private SeatStatus status;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class VenueSectionInputDto {
        private Long id;
        private String code;
        private String name;
        private SectionType sectionType;
        private String shapeType;
        private String ticketTypeCode;
        private Long ticketTypeId;
        private Double posX;
        private Double posY;
        private Double width;
        private Double height;
        private Double rotation;
        private Double curveAngle;
        private String svgPath;
        private String fillColor;
        private Integer capacity;
        private Integer rowCount;
        private Integer colCount;
        private Double rowGap;
        private Double seatGap;
        private String rowPrefix;
        private String numberingRule;
        private Integer sortOrder;
        private List<CustomSeatInputDto> seats;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class VenueSectionDto {
        private Long id;
        private String code;
        private String name;
        private SectionType sectionType;
        private String shapeType;
        private Long ticketTypeId;
        private String ticketTypeCode;
        private String ticketTypeName;
        private String color;
        private BigDecimal price;
        private Double posX;
        private Double posY;
        private Double width;
        private Double height;
        private Double rotation;
        private Double curveAngle;
        private String svgPath;
        private String fillColor;
        private Integer capacity;
        private Integer soldCount;
        private Integer remainingCapacity;
        private Integer rowCount;
        private Integer colCount;
        private Double rowGap;
        private Double seatGap;
        private String rowPrefix;
        private String numberingRule;
        private Integer sortOrder;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatMapConfigInputDto {
        private Double viewportWidth;
        private Double viewportHeight;
        private String backgroundUrl;
        private List<VenueSectionInputDto> sections;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatMapResponseDto {
        private Long eventId;
        private String eventTitle;
        private SeatMapMode seatMapMode;
        private Double viewportWidth;
        private Double viewportHeight;
        private String backgroundUrl;
        private Integer maxTicketsPerUser;
        private Long holdTtlSeconds;
        private List<TicketTypeDto> ticketTypes;
        private List<VenueSectionDto> sections;
        private List<SeatDto> seats;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class EventCreateRequest {
        @NotBlank(message = "Tên sự kiện không được để trống")
        private String title;

        private String description;

        @NotNull(message = "Danh mục sự kiện không được để trống")
        private Long categoryId;

        @NotNull(message = "Thời gian bắt đầu không được để trống")
        private LocalDateTime startTime;

        @NotNull(message = "Thời gian kết thúc không được để trống")
        private LocalDateTime endTime;

        @NotBlank(message = "Địa điểm không được để trống")
        private String location;

        @NotNull(message = "Số lượng người tham gia tối đa không được để trống")
        @Min(value = 1, message = "Số lượng người tham gia phải lớn hơn 0")
        private Integer maxAttendees;

        private BigDecimal estimatedBudget;

        private String bannerUrl;

        private Boolean hasSeatMap;
        private Integer seatRows;
        private Integer seatCols;
        private SeatMapMode seatMapMode;
        private Integer maxTicketsPerUser;
        private List<TicketTypeInputDto> ticketTypes;
        private SeatMapConfigInputDto seatMapConfig;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class EventUpdateRequest {
        private String title;
        private String description;
        private Long categoryId;
        private LocalDateTime startTime;
        private LocalDateTime endTime;
        private String location;
        private Integer maxAttendees;
        private BigDecimal estimatedBudget;
        private String bannerUrl;
        private EventStatus status;
        private Boolean hasSeatMap;
        private Integer seatRows;
        private Integer seatCols;
        private SeatMapMode seatMapMode;
        private Integer maxTicketsPerUser;
        private List<TicketTypeInputDto> ticketTypes;
        private SeatMapConfigInputDto seatMapConfig;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class EventResponseDto {
        private Long id;
        private String title;
        private String description;
        private Long categoryId;
        private String categoryName;
        private Long organizerId;
        private String organizerName;
        private LocalDateTime startTime;
        private LocalDateTime endTime;
        private String location;
        private Integer maxAttendees;
        private Integer registeredAttendees;
        private Boolean canModify;
        private String modificationBlockedReason;
        private Integer remainingSeats;
        private BigDecimal estimatedBudget;
        private EventStatus status;
        private String statusText;
        private String bannerUrl;
        private Boolean hasSeatMap;
        private Integer seatRows;
        private Integer seatCols;
        private SeatMapMode seatMapMode;
        private Integer maxTicketsPerUser;
        private BigDecimal minTicketPrice;
        private BigDecimal maxTicketPrice;
        private Boolean isFreeEvent;
        private List<TicketTypeDto> ticketTypes;
        private Double averageRating;
        private Integer feedbackCount;
        private LocalDateTime createdAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatDto {
        private Long id;
        private Long eventId;
        private Long sectionId;
        private String sectionName;
        private Long ticketTypeId;
        private String ticketTypeName;
        private BigDecimal price;
        private String color;
        private String seatCode;
        private String rowLabel;
        private String seatLabel;
        private Integer seatRow;
        private Integer seatCol;
        private Double posX;
        private Double posY;
        private Double radius;
        private Double angle;
        private String seatType;
        private SeatStatus status;
        private Boolean isBooked;
        private Boolean heldByCurrentUser;
        private LocalDateTime holdExpiresAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SeatBlockRequest {
        @NotNull(message = "Danh sách ghế không được để trống")
        private List<Long> seatIds;
        @NotNull(message = "Trạng thái khóa không được để trống")
        private Boolean blocked;
    }
}
