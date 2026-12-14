package com.qlsk.repository;

import com.qlsk.entity.PaymentStatus;
import com.qlsk.entity.TicketOrder;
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
public interface TicketOrderRepository extends JpaRepository<TicketOrder, Long> {
    Optional<TicketOrder> findByOrderCode(String orderCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM TicketOrder o WHERE o.orderCode = :code")
    Optional<TicketOrder> findByOrderCodeForUpdate(@Param("code") String code);

    List<TicketOrder> findByPaymentStatusAndExpiresAtBefore(PaymentStatus status, LocalDateTime cutoff);

    List<TicketOrder> findByUserIdOrderByCreatedAtDesc(Long userId);
}
