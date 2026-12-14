package com.qlsk.repository;

import com.qlsk.entity.VenueSection;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface VenueSectionRepository extends JpaRepository<VenueSection, Long> {
    List<VenueSection> findByEventIdOrderBySortOrderAscIdAsc(Long eventId);
    void deleteByEventId(Long eventId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM VenueSection s WHERE s.id = :id")
    Optional<VenueSection> findByIdForUpdate(@Param("id") Long id);
}
