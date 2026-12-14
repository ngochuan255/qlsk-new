package com.qlsk.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Event {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "LONGTEXT")
    private String description;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "organizer_id", nullable = false)
    private User organizer;

    @Column(name = "start_time", nullable = false)
    private LocalDateTime startTime;

    @Column(name = "end_time", nullable = false)
    private LocalDateTime endTime;

    @Column(nullable = false, length = 255)
    private String location;

    @Builder.Default
    @Column(name = "max_attendees", nullable = false)
    private Integer maxAttendees = 50;

    @Builder.Default
    @Column(name = "has_registration_history")
    private Boolean hasRegistrationHistory = false;

    @Builder.Default
    @Column(name = "estimated_budget", precision = 15, scale = 2)
    private BigDecimal estimatedBudget = BigDecimal.ZERO;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EventStatus status = EventStatus.DRAFT;

    @Column(name = "banner_url", length = 500)
    private String bannerUrl;

    @Builder.Default
    @Column(name = "has_seat_map")
    private Boolean hasSeatMap = false;

    @Builder.Default
    @Column(name = "seat_rows")
    private Integer seatRows = 0;

    @Builder.Default
    @Column(name = "seat_cols")
    private Integer seatCols = 0;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "seat_map_mode", length = 20)
    private SeatMapMode seatMapMode = SeatMapMode.NONE;

    @Builder.Default
    @Column(name = "map_viewport_width")
    private Double mapViewportWidth = 1200.0;

    @Builder.Default
    @Column(name = "map_viewport_height")
    private Double mapViewportHeight = 800.0;

    @Column(name = "map_background_url", length = 500)
    private String mapBackgroundUrl;

    @Column(name = "max_tickets_per_user")
    private Integer maxTicketsPerUser;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by")
    private User approvedBy;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
