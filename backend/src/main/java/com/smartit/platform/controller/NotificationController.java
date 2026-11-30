package com.smartit.platform.controller;

import com.smartit.platform.dto.domain.DomainDtos.NotificationReadRequest;
import com.smartit.platform.dto.domain.DomainDtos.NotificationResponse;
import com.smartit.platform.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "Notifications", description = "Operational alerts and SLA warning feed")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    @Operation(summary = "List all workspace notifications ordered newest first")
    public ResponseEntity<List<NotificationResponse>> list() {
        return ResponseEntity.ok(notificationService.listAll());
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a notification as read or unread")
    public ResponseEntity<NotificationResponse> setRead(
        @PathVariable String id,
        @RequestBody NotificationReadRequest request
    ) {
        return ResponseEntity.ok(notificationService.setRead(id, request.read()));
    }

    @PostMapping("/mark-all-read")
    @Operation(summary = "Mark all notifications as read")
    public ResponseEntity<Void> markAllRead() {
        notificationService.markAllRead();
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Dismiss a notification")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        notificationService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
