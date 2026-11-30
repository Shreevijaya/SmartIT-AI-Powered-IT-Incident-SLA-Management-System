package com.smartit.platform.repository;

import com.smartit.platform.entity.KbArticle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface KbArticleRepository extends JpaRepository<KbArticle, String>, JpaSpecificationExecutor<KbArticle> {
}
