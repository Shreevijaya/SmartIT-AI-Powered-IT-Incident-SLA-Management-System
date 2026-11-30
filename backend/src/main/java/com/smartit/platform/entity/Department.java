package com.smartit.platform.entity;

import com.smartit.platform.entity.enums.SlaTier;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "departments")
public class Department extends BaseAuditEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, unique = true, length = 120)
    private String name;

    @Column(nullable = false, unique = true, length = 24)
    private String code;

    @Column(name = "lead_id", length = 64)
    private String leadId;

    @Column(name = "email_alias", nullable = false, length = 160)
    private String emailAlias;

    @Enumerated(EnumType.STRING)
    @Column(name = "sla_tier", nullable = false, length = 32)
    private SlaTier slaTier = SlaTier.Gold;

    @Column(name = "cost_center", nullable = false, length = 40)
    private String costCenter;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description = "";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getLeadId() { return leadId; }
    public void setLeadId(String leadId) { this.leadId = leadId; }
    public String getEmailAlias() { return emailAlias; }
    public void setEmailAlias(String emailAlias) { this.emailAlias = emailAlias; }
    public SlaTier getSlaTier() { return slaTier; }
    public void setSlaTier(SlaTier slaTier) { this.slaTier = slaTier; }
    public String getCostCenter() { return costCenter; }
    public void setCostCenter(String costCenter) { this.costCenter = costCenter; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}
