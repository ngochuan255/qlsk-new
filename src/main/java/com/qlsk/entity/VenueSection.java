package com.qlsk.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "venue_sections")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VenueSection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "event_id", nullable = false)
    private Event event;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_type_id")
    private TicketType ticketType;

    @Column(length = 50)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "section_type", nullable = false, length = 20)
    private SectionType sectionType = SectionType.SEATED;

    @Builder.Default
    @Column(name = "shape_type", length = 20)
    private String shapeType = "RECT";

    @Builder.Default
    @Column(name = "pos_x")
    private Double posX = 0.0;

    @Builder.Default
    @Column(name = "pos_y")
    private Double posY = 0.0;

    @Builder.Default
    private Double width = 240.0;

    @Builder.Default
    private Double height = 140.0;

    @Builder.Default
    private Double rotation = 0.0;

    @Builder.Default
    @Column(name = "curve_angle")
    private Double curveAngle = 0.0;

    @Column(name = "svg_path", columnDefinition = "TEXT")
    private String svgPath;

    @Column(name = "fill_color", length = 20)
    private String fillColor;

    @Builder.Default
    private Integer capacity = 0;

    @Builder.Default
    @Column(name = "sold_count", nullable = false)
    private Integer soldCount = 0;

    @Builder.Default
    @Column(name = "row_count")
    private Integer rowCount = 0;

    @Builder.Default
    @Column(name = "col_count")
    private Integer colCount = 0;

    @Builder.Default
    @Column(name = "row_gap")
    private Double rowGap = 36.0;

    @Builder.Default
    @Column(name = "seat_gap")
    private Double seatGap = 34.0;

    @Column(name = "row_prefix", length = 20)
    private String rowPrefix;

    @Builder.Default
    @Column(name = "numbering_rule", length = 30)
    private String numberingRule = "L_TO_R";

    @Builder.Default
    @Column(name = "sort_order")
    private Integer sortOrder = 0;
}
