package com.smartit.platform.service;

import com.smartit.platform.dto.domain.DomainDtos.KbArticleRequest;
import com.smartit.platform.dto.domain.DomainDtos.KbArticleResponse;
import com.smartit.platform.entity.KbArticle;
import com.smartit.platform.entity.User;
import com.smartit.platform.entity.enums.ArticleStatus;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.KbArticleRepository;
import com.smartit.platform.repository.UserRepository;
import com.smartit.platform.security.SecurityUtils;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class KbArticleService {

    private final KbArticleRepository kbArticleRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    public KbArticleService(
        KbArticleRepository kbArticleRepository,
        UserRepository userRepository,
        AuditLogService auditLogService
    ) {
        this.kbArticleRepository = kbArticleRepository;
        this.userRepository = userRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public List<KbArticleResponse> list(String search, String category, ArticleStatus status) {
        Specification<KbArticle> spec = (root, query, cb) -> {
            List<Predicate> preds = new ArrayList<>();
            if (category != null && !category.isBlank() && !"All".equalsIgnoreCase(category)) {
                preds.add(cb.equal(root.get("category"), category));
            }
            if (status != null) {
                preds.add(cb.equal(root.get("status"), status));
            }
            if (search != null && !search.isBlank()) {
                String pat = "%" + search.trim().toLowerCase() + "%";
                preds.add(cb.or(
                    cb.like(cb.lower(root.get("title")), pat),
                    cb.like(cb.lower(root.get("summary")), pat),
                    cb.like(cb.lower(root.get("content")), pat)
                ));
            }
            return cb.and(preds.toArray(new Predicate[0]));
        };
        return kbArticleRepository.findAll(spec, Sort.by(Sort.Direction.DESC, "updatedAt"))
            .stream().map(KbArticleService::toResponse).toList();
    }

    @Transactional
    public KbArticleResponse create(KbArticleRequest req) {
        User author = userRepository.findById(SecurityUtils.getCurrentUserId())
            .orElseGet(() -> userRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Author user not found")));

        int maxNum = kbArticleRepository.findAll().stream()
            .mapToInt(k -> {
                try {
                    return Integer.parseInt(k.getId().replaceAll("\\D", ""));
                } catch (NumberFormatException ex) {
                    return 200;
                }
            })
            .max()
            .orElse(204);

        KbArticle art = new KbArticle();
        art.setId("KB-" + (Math.max(200, maxNum) + 1));
        art.setTitle(req.title().trim());
        art.setCategory(req.category().trim());
        art.setSummary(req.summary().trim());
        art.setContent(req.content().trim());
        art.setAuthor(author);
        art.setStatus(req.status());
        art.setReadTimeMins(req.readTimeMins());
        art.setViews(1);

        KbArticle saved = kbArticleRepository.save(art);
        auditLogService.record("KB_CREATED", "KbArticle", saved.getId(), saved.getTitle());
        return toResponse(saved);
    }

    @Transactional
    public KbArticleResponse update(String id, KbArticleRequest req) {
        KbArticle art = kbArticleRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("KB article not found: " + id));
        art.setTitle(req.title().trim());
        art.setCategory(req.category().trim());
        art.setSummary(req.summary().trim());
        art.setContent(req.content().trim());
        art.setStatus(req.status());
        art.setReadTimeMins(req.readTimeMins());
        KbArticle saved = kbArticleRepository.save(art);
        auditLogService.record("KB_UPDATED", "KbArticle", saved.getId(), saved.getTitle());
        return toResponse(saved);
    }

    @Transactional
    public KbArticleResponse recordView(String id) {
        KbArticle art = kbArticleRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("KB article not found: " + id));
        art.setViews(art.getViews() + 1);
        return toResponse(kbArticleRepository.save(art));
    }

    @Transactional
    public KbArticleResponse vote(String id, boolean helpful) {
        KbArticle art = kbArticleRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("KB article not found: " + id));
        if (helpful) {
            art.setHelpfulCount(art.getHelpfulCount() + 1);
        } else {
            art.setNotHelpfulCount(art.getNotHelpfulCount() + 1);
        }
        return toResponse(kbArticleRepository.save(art));
    }

    @Transactional
    public void delete(String id) {
        if (!kbArticleRepository.existsById(id)) {
            throw new ResourceNotFoundException("KB article not found: " + id);
        }
        kbArticleRepository.deleteById(id);
        auditLogService.record("KB_DELETED", "KbArticle", id, "Deleted Knowledge Base article");
    }

    public static KbArticleResponse toResponse(KbArticle k) {
        return new KbArticleResponse(
            k.getId(),
            k.getTitle(),
            k.getCategory(),
            k.getSummary(),
            k.getContent(),
            k.getAuthor().getId(),
            k.getStatus(),
            k.getViews(),
            k.getHelpfulCount(),
            k.getNotHelpfulCount(),
            k.getUpdatedAt(),
            k.getReadTimeMins()
        );
    }
}
