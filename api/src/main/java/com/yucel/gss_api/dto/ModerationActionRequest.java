package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Admin reddetme aksiyonu için body: sebep (note) zorunlu.
 * Approve için body opsiyonel (boş geçilebilir).
 */
public class ModerationActionRequest {

    @NotBlank(message = "note zorunlu (red sebebi)")
    private String note;

    public ModerationActionRequest() {}

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
