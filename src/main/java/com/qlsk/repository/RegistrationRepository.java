package com.qlsk.repository;

import com.qlsk.entity.Registration;
import com.qlsk.entity.RegistrationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface RegistrationRepository extends JpaRepository<Registration, Long> {
    boolean existsByEventId(Long eventId);
    List<Registration> findByUserIdOrderByRegisteredAtDesc(Long userId);
    List<Registration> findByEventIdOrderByRegisteredAtAsc(Long eventId);
    List<Registration> findByOrderId(Long orderId);
    Optional<Registration> findByQrCodeToken(String qrCodeToken);
    Optional<Registration> findByRegistrationCode(String registrationCode);
    Optional<Registration> findByEventIdAndUserIdAndStatus(Long eventId, Long userId, RegistrationStatus status);
    boolean existsByEventIdAndUserIdAndStatus(Long eventId, Long userId, RegistrationStatus status);
    long countByEventIdAndStatus(Long eventId, RegistrationStatus status);
    long countByStatus(RegistrationStatus status);

    @Query("SELECT COUNT(r) FROM Registration r LEFT JOIN r.order o WHERE r.event.id = :eventId AND " +
           "(r.status = com.qlsk.entity.RegistrationStatus.CONFIRMED OR " +
           "(r.status = com.qlsk.entity.RegistrationStatus.PENDING_PAYMENT AND (o IS NULL OR o.expiresAt > :now)))")
    long countActiveByEventId(@Param("eventId") Long eventId, @Param("now") LocalDateTime now);

    @Query("SELECT COUNT(r) FROM Registration r LEFT JOIN r.order o WHERE r.event.id = :eventId AND r.user.id = :userId AND " +
           "(r.status = com.qlsk.entity.RegistrationStatus.CONFIRMED OR " +
           "(r.status = com.qlsk.entity.RegistrationStatus.PENDING_PAYMENT AND (o IS NULL OR o.expiresAt > :now)))")
    long countActiveByEventIdAndUserId(@Param("eventId") Long eventId, @Param("userId") Long userId, @Param("now") LocalDateTime now);
}
