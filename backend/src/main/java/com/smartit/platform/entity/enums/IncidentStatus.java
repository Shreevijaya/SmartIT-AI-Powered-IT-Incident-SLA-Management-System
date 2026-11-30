package com.smartit.platform.entity.enums;

public enum IncidentStatus {
    New,
    In_Progress("In Progress"),
    Pending,
    Resolved,
    Closed;

    private final String displayValue;

    IncidentStatus() {
        this.displayValue = name();
    }

    IncidentStatus(String displayValue) {
        this.displayValue = displayValue;
    }

    public String getDisplayValue() {
        return displayValue;
    }

    public static IncidentStatus fromLabel(String value) {
        if (value == null) return New;
        for (IncidentStatus s : values()) {
            if (s.name().equalsIgnoreCase(value) || s.displayValue.equalsIgnoreCase(value)) {
                return s;
            }
        }
        throw new IllegalArgumentException("Unknown IncidentStatus: " + value);
    }
}
