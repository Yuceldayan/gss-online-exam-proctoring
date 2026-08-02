package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * KVKK rıza request body'si.
 * Frontend Lobby'deki "Kabul Ediyorum" checkbox tıklandığında gönderir.
 */
public class ConsentRequest {

    @NotNull(message = "examId zorunlu")
    private Long examId;

    @NotBlank(message = "rıza metni versiyonu zorunlu")
    private String consentTextVersion;

    public Long getExamId() { return examId; }
    public void setExamId(Long examId) { this.examId = examId; }

    public String getConsentTextVersion() { return consentTextVersion; }
    public void setConsentTextVersion(String consentTextVersion) { this.consentTextVersion = consentTextVersion; }
}
