package com.smartit.platform.repository;

import com.smartit.platform.entity.Incident;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.entity.enums.IncidentStatus;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface IncidentRepository extends JpaRepository<Incident, String>, JpaSpecificationExecutor<Incident> {
    long countByStatusNotIn(List<IncidentStatus> statuses);
    long countByPriorityAndStatusNotIn(IncidentPriority priority, List<IncidentStatus> statuses);
    long countByDepartmentIdAndStatusNotIn(String departmentId, List<IncidentStatus> statuses);
    long countByAssigneeIdAndStatusNotIn(String assigneeId, List<IncidentStatus> statuses);
}
