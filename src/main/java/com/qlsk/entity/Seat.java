package com.qlsk.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "seats", uniqueConstraints = {
    @UniqueConstraint(name = "uk_event_seat", columnNames = {"event_id", "seat_code"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Seat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "event_id", nullable = false)
    private Event event;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "section_id")
    private VenueSection section;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_type_id")
    private TicketType ticketType;

    @Column(name = "seat_code", nullable = false, length = 30)
    private String seatCode; // A1, A2, B1...

    @Column(name = "row_label", length = 20)
    private String rowLabel;

    @Column(name = "seat_label", length = 20)
    private String seatLabel;

    @Column(name = "seat_row", nullable = false)
    private Integer seatRow;

    @Column(name = "seat_col", nullable = false)
    private Integer seatCol;

    @Column(name = "pos_x")
    private Double posX;

    @Column(name = "pos_y")
    private Double posY;

    @Builder.Default
    private Double radius = 14.0;

    @Builder.Default
    private Double angle = 0.0;

    @Builder.Default
    @Column(name = "seat_type", length = 40)
    private String seatType = "STANDARD"; // STANDARD, VIP, or TicketType name

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "seat_status", length = 20)
    private SeatStatus status = SeatStatus.AVAILABLE;

    @Builder.Default
    @Column(name = "is_booked")
    private Boolean isBooked = false;

    @Column(name = "held_by_user_id")
    private Long heldByUserId;

    @Column(name = "hold_order_code", length = 40)
    private String holdOrderCode;

    @Column(name = "hold_expires_at")
    private LocalDateTime holdExpiresAt;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;
}
