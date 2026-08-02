package com.yucel.gss_api.dto;

import java.util.ArrayList;
import java.util.List;

public class CreateQuestionRequest {

    private String content;      // soru metni
    private String codeBlock;    // opsiyonel
    private String imageUrl;     // opsiyonel
    private List<OptionDto> options = new ArrayList<>();

    // ---------------- GETTER / SETTER ----------------

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getCodeBlock() {
        return codeBlock;
    }

    public void setCodeBlock(String codeBlock) {
        this.codeBlock = codeBlock;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public List<OptionDto> getOptions() {
        return options;
    }

    // ✅ null gelirse NPE olmasın
    public void setOptions(List<OptionDto> options) {
        this.options = (options != null) ? options : new ArrayList<>();
    }

    // =========================
    // INNER DTO: OPTION
    // =========================
    public static class OptionDto {

        private String label;     // A / B / C / D / E
        private String text;      // şık metni
        private boolean correct;  // doğru mu?

        public String getLabel() {
            return label;
        }

        public void setLabel(String label) {
            this.label = label;
        }

        public String getText() {
            return text;
        }

        public void setText(String text) {
            this.text = text;
        }

        // ✅ Jackson & JavaBean standard
        public boolean isCorrect() {
            return correct;
        }

        // ✅ geriye dönük uyum (frontend bazen bunu çağırır)
        public boolean getCorrect() {
            return correct;
        }

        public void setCorrect(boolean correct) {
            this.correct = correct;
        }
    }
}
