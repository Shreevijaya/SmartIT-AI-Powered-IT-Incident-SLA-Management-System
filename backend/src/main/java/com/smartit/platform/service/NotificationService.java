package com.smartit.platform.service;

import com.smartit.platform.dto.domain.DomainDtos.NotificationResponse;
import com.smartit.platform.entity.Notification;
import com.smartit.platform.entity.enums.NotificationCategory;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.NotificationRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> listAll() {
        return notificationRepository.findAllByOrderByCreatedAtDesc()
            .stream().map(NotificationService::toResponse).toList();
    }

    @Transactional
    public NotificationResponse create(
        String title,
        String message,
        NotificationCategory category,
        String targetPage,
        String targetId
    ) {
        Notification n = new Notification();
        n.setId("notif-" + UUID.randomUUID().toString().substring(0, 8));
        n.setTitle(title);
        n.setMessage(message);
        n.setCategory(category);
        n.setRead(false);
        n.setTargetPage(targetPage);
        n.setTargetId(targetId);
        n.setCreatedAt(Instant.now());
        return toResponse(notificationRepository.save(n));
    }

    @Transactional
    public NotificationResponse setRead(String id, boolean read) {
        Notification n = notificationRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Notification not found: " + id));
        n.setRead(read);
        return toResponse(notificationRepository.save(n));
    }

    @Transactional
    public void markAllRead() {
        List<Notification> all = notificationRepository.findAll();
        all.forEach(n -> n.setRead(true));
        notificationRepository.saveAll(all);
    }

    @Transactional
    public void delete(String id) {
        if (!notificationRepository.existsById(id)) {
            throw new ResourceNotFoundException("Notification not found: " + id);
        }
        notificationRepository.deleteById(id);
    }

    public static NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
            n.getId(),
            n.getTitle(),
            n.getMessage(),
            n.getCategory(),
            n.isRead(),
            n.getCreatedAt(),
            n.getTargetPage(),
            n.getTargetId()
        );
    }
}
