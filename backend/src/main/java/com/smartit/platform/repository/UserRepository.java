package com.smartit.platform.repository;

import com.smartit.platform.entity.User;
import com.smartit.platform.entity.enums.UserRole;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface UserRepository extends JpaRepository<User, String>, JpaSpecificationExecutor<User> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    Optional<User> findFirstByRole(UserRole role);
    long countByDepartmentId(String departmentId);
}
