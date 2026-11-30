package com.smartit.platform.entity;

import com.smartit.platform.entity.enums.IncidentStatus;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class IncidentStatusConverter implements AttributeConverter<IncidentStatus, String> {
    @Override
    public String convertToDatabaseColumn(IncidentStatus attribute) {
        return attribute == null ? null : attribute.getDisplayValue();
    }

    @Override
    public IncidentStatus convertToEntityAttribute(String dbData) {
        return dbData == null ? null : IncidentStatus.fromLabel(dbData);
    }
}
