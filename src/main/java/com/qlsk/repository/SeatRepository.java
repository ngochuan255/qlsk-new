package com.qlsk.repository;

import com.qlsk.entity.Seat;
import com.qlsk.entity.SeatStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface SeatRepository extends JpaRepository<Seat, Long> {
    List<Seat> findByEventIdOrderBySeatRowAscSeatColAsc(Long eventId);
    Optional<Seat> findByEventIdAndSeatCode(Long eventId, String seatCode);
    long countByEventId(Long eventId);
    long countByEventIdAndIsBookedTrue(Long eventId);
    long countByEventIdAndIsBookedFalse(Long eventId);
    void deleteByEventId(Long eventId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Seat s WHERE s.id = :id")
    Optional<Seat> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Seat s WHERE s.id IN :ids")
    List<Seat> findAllByIdInForUpdate(@Param("ids") List<Long> ids);

    @Query("SELECT s FROM Seat s WHERE s.status = com.qlsk.entity.SeatStatus.HELD AND s.holdExpiresAt < :now")
    List<Seat> findExpiredHeldSeats(@Param("now") LocalDateTime now);

    List<Seat> findByEventIdAndHeldByUserIdAndStatus(Long eventId, Long userId, SeatStatus status);
}
