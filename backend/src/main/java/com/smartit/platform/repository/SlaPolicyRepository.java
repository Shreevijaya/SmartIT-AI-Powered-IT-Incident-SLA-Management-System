package com.smartit.platform.repository;

import com.smartit.platform.entity.SlaPolicy;
import com.smartit.platform.entity.enums.IncidentPriority;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SlaPolicyRepository extends JpaRepository<SlaPolicy, String> {
    Optional<SlaPolicy> findFirstByPriorityAndActiveTrue(IncidentPriority priority);
}
