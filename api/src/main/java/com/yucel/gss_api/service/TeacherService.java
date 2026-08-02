package com.yucel.gss_api.service;

/*
  BU DOSYA NE?
  - TeacherService = "Öğretmenin yapabildiği tüm işlerin beyni"
*/

import com.yucel.gss_api.dto.CreateQuestionRequest;
import com.yucel.gss_api.dto.UpdateQuestionRequest;
import com.yucel.gss_api.entity.*;
import com.yucel.gss_api.exception.ConflictException;
import com.yucel.gss_api.repository.ExamAnswerRepository;
import com.yucel.gss_api.repository.ExamQuestionRepository;
import com.yucel.gss_api.repository.ExamRepository;
import com.yucel.gss_api.repository.QuestionRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class TeacherService {

    private final QuestionRepository questionRepository;
    private final ExamRepository examRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final ExamAnswerRepository examAnswerRepository; // ✅ HAFTA 2 fix

    private static final List<String> LABELS = List.of("A", "B", "C", "D", "E");

    public TeacherService(
            QuestionRepository questionRepository,
            ExamRepository examRepository,
            ExamQuestionRepository examQuestionRepository,
            ExamAnswerRepository examAnswerRepository   // ✅ HAFTA 2 fix
    ) {
        this.questionRepository = questionRepository;
        this.examRepository = examRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.examAnswerRepository = examAnswerRepository;  // ✅ HAFTA 2 fix
    }

    // ==========================================================
    // 0) ORTAK KONTROLLER
    // ==========================================================

    /**
     * ✅ HAFTA 8 FIX (Bug #2):
     * Controller seviyesinde @PreAuthorize("hasAnyRole('TEACHER','ADMIN')") zaten
     * koruma yapıyor, ama bu metod sadece Role.TEACHER kabul ediyordu — çelişki vardı.
     *
     * Çözüm: TEACHER ve ADMIN'in her ikisi de bu service'i çağırabilir. Admin
     * gerektiğinde sınav/soru oluşturup yönetebilir (örn. demo veya migration için).
     *
     * NOT: Ownership kontrolü ensureOwnership() metodunda yapılır — admin başka
     * bir teacher'ın sınavına dokunamaz. İleride "admin her şeyi yönetebilir" istersen
     * ensureOwnership içine "if (teacher.getRole() == Role.ADMIN) return;" eklenebilir.
     */
    private void requireTeacher(User user) {
        if (user == null) {
            throw new RuntimeException("Kullanıcı bilgisi boş (null) geldi");
        }
        if (user.getRole() != Role.TEACHER && user.getRole() != Role.ADMIN) {
            throw new RuntimeException("Bu işlem için TEACHER veya ADMIN yetkisi gerekiyor");
        }
    }

    private void validateExamTimes(LocalDateTime startAt, LocalDateTime endAt, int durationMinutes) {
        if (startAt == null || endAt == null) throw new IllegalArgumentException("Sınav başlangıç/bitiş zamanı boş olamaz");
        if (!startAt.isBefore(endAt)) throw new IllegalArgumentException("startAt, endAt'tan önce olmalıdır");
        if (durationMinutes <= 0) throw new IllegalArgumentException("Sınav süresi 0 veya negatif olamaz");
    }

    private void ensureOwnership(User teacher, User createdBy) {
        if (createdBy == null || createdBy.getId() == null) throw new RuntimeException("Kayıt sahibi (createdBy) bulunamadı");
        if (!createdBy.getId().equals(teacher.getId())) throw new RuntimeException("Bu kayıt size ait değil");
    }

    // ✅ EK: soru şık doğrulama + normalize
    private List<CreateQuestionRequest.OptionDto> normalizeCreateOptions(List<CreateQuestionRequest.OptionDto> options) {
        if (options == null) return List.of();

        // label büyük harfe çek
        List<CreateQuestionRequest.OptionDto> out = new ArrayList<>();
        for (CreateQuestionRequest.OptionDto o : options) {
            if (o == null) continue;
            String label = (o.getLabel() == null) ? "" : o.getLabel().trim().toUpperCase();
            String text = (o.getText() == null) ? "" : o.getText().trim();
            boolean correct = o.isCorrect() || o.getCorrect();
            CreateQuestionRequest.OptionDto n = new CreateQuestionRequest.OptionDto();
            n.setLabel(label);
            n.setText(text);
            n.setCorrect(correct);
            out.add(n);
        }
        return out;
    }

    private List<UpdateQuestionRequest.OptionDto> normalizeUpdateOptions(List<UpdateQuestionRequest.OptionDto> options) {
        if (options == null) return List.of();

        List<UpdateQuestionRequest.OptionDto> out = new ArrayList<>();
        for (UpdateQuestionRequest.OptionDto o : options) {
            if (o == null) continue;
            String label = (o.getLabel() == null) ? "" : o.getLabel().trim().toUpperCase();
            String text = (o.getText() == null) ? "" : o.getText().trim();
            boolean correct = o.isCorrect() || o.getCorrect();
            UpdateQuestionRequest.OptionDto n = new UpdateQuestionRequest.OptionDto();
            n.setLabel(label);
            n.setText(text);
            n.setCorrect(correct);
            out.add(n);
        }
        return out;
    }

    private void validateOptionsCommon(List<String> labels, Map<String, String> labelToText, int correctCount) {
        if (labelToText.size() != 5) throw new IllegalArgumentException("Şıklar A–E olmalı");
        for (String l : labels) {
            String t = labelToText.get(l);
            if (t == null || t.trim().isEmpty()) throw new IllegalArgumentException("Tüm şıklar dolu olmalı");
        }
        if (correctCount != 1) throw new IllegalArgumentException("1 tane doğru şık seçilmeli");
    }

    // ==========================================================
    // 1) QUESTION (SORU) İŞLEMLERİ
    // ==========================================================

    // ✅ DEĞİŞTİ: artık content + codeBlock + imageUrl + options kaydediyoruz
    @Transactional
    public Question createQuestion(CreateQuestionRequest request, User teacher) {
        requireTeacher(teacher);

        String content = (request != null) ? request.getContent() : null;
        if (content == null || content.trim().isEmpty()) throw new IllegalArgumentException("Soru içeriği boş olamaz");

        Question question = new Question(content.trim(), teacher);

        String codeBlock = (request != null) ? request.getCodeBlock() : null;
        String imageUrl = (request != null) ? request.getImageUrl() : null;

        if (codeBlock != null && !codeBlock.trim().isEmpty()) question.setCodeBlock(codeBlock);
        if (imageUrl != null && !imageUrl.trim().isEmpty()) question.setImageUrl(imageUrl.trim());

        // options
        List<CreateQuestionRequest.OptionDto> opts = normalizeCreateOptions(request != null ? request.getOptions() : null);

        Map<String, String> labelToText = new HashMap<>();
        int correctCount = 0;

        for (CreateQuestionRequest.OptionDto o : opts) {
            String l = o.getLabel();
            if (!LABELS.contains(l)) continue; // label dışında geleni yok say
            labelToText.put(l, o.getText());
        }

        for (String l : LABELS) {
            // labelToText'te yoksa boş say (validate patlatacak)
            String t = labelToText.get(l);
            boolean correct = opts.stream().anyMatch(x -> l.equals(x.getLabel()) && (x.isCorrect() || x.getCorrect()));
            if (correct) correctCount++;

            QuestionOption qo = new QuestionOption(l, (t == null ? "" : t), correct);
            question.addOption(qo);
        }

        validateOptionsCommon(LABELS, labelToText, correctCount);

        return questionRepository.save(question);
    }

    @Transactional(readOnly = true)
    public List<Question> listMyQuestions(User teacher) {
        requireTeacher(teacher);
        return questionRepository.findByCreatedByIdWithOptions(teacher.getId());
    }

    // ✅ EK: Detay (view/edit bunu çağıracak)
    @Transactional(readOnly = true)
    public Question getMyQuestionDetail(Long questionId, User teacher) {
        requireTeacher(teacher);
        if (questionId == null) throw new IllegalArgumentException("questionId boş olamaz");

        Question q = questionRepository.findByIdWithOptions(questionId)
                .orElseThrow(() -> new RuntimeException("Soru bulunamadı: id=" + questionId));

        ensureOwnership(teacher, q.getCreatedBy());
        return q;
    }

    // ✅ EK: Update (edit kaydet için)
    @Transactional
    public Question updateQuestion(Long questionId, UpdateQuestionRequest request, User teacher) {
        requireTeacher(teacher);
        if (questionId == null) throw new IllegalArgumentException("questionId boş olamaz");

        Question q = questionRepository.findByIdWithOptions(questionId)
                .orElseThrow(() -> new RuntimeException("Soru bulunamadı: id=" + questionId));

        ensureOwnership(teacher, q.getCreatedBy());

        String content = (request != null) ? request.getContent() : null;
        if (content == null || content.trim().isEmpty()) throw new IllegalArgumentException("Soru içeriği boş olamaz");
        q.setContent(content.trim());

        String codeBlock = (request != null) ? request.getCodeBlock() : null;
        String imageUrl = (request != null) ? request.getImageUrl() : null;

        q.setCodeBlock((codeBlock != null && !codeBlock.trim().isEmpty()) ? codeBlock : null);
        q.setImageUrl((imageUrl != null && !imageUrl.trim().isEmpty()) ? imageUrl.trim() : null);

        // options reset (orphanRemoval=true -> eski şıklar silinir)
        q.getOptions().clear();

        List<UpdateQuestionRequest.OptionDto> opts = normalizeUpdateOptions(request != null ? request.getOptions() : null);

        Map<String, String> labelToText = new HashMap<>();
        int correctCount = 0;

        for (UpdateQuestionRequest.OptionDto o : opts) {
            String l = o.getLabel();
            if (!LABELS.contains(l)) continue;
            labelToText.put(l, o.getText());
        }

        for (String l : LABELS) {
            String t = labelToText.get(l);
            boolean correct = opts.stream().anyMatch(x -> l.equals(x.getLabel()) && (x.isCorrect() || x.getCorrect()));
            if (correct) correctCount++;

            QuestionOption qo = new QuestionOption(l, (t == null ? "" : t), correct);
            q.addOption(qo);
        }

        validateOptionsCommon(LABELS, labelToText, correctCount);

        return questionRepository.save(q);
    }

    @Transactional
    public void deleteQuestion(Long questionId, User teacher) {
        requireTeacher(teacher);
        if (questionId == null) throw new IllegalArgumentException("questionId boş olamaz");

        Question question = questionRepository.findById(questionId)
                .orElseThrow(() -> new RuntimeException("Soru bulunamadı: id=" + questionId));

        ensureOwnership(teacher, question.getCreatedBy());

        // ✅ HAFTA 2 fix: bu soru herhangi bir öğrenci tarafından cevaplandı mı?
        // Cevaplandıysa silmek, exam_answers tablosundaki FK constraint'i ihlal eder
        // (PostgreSQL 23503). Veri bütünlüğünü korumak için baştan reddediyoruz —
        // kullanıcıya anlaşılır bir mesaj dönüyoruz (400 yerine 409 Conflict).
        if (examAnswerRepository.existsByQuestion_Id(questionId)) {
            throw new ConflictException(
                "Bu soru en az bir öğrenci tarafından cevaplandığı için silinemez. " +
                "İstatistik bütünlüğünü korumak amacıyla silme işlemi engellendi. " +
                "İsterseniz soruyu sınavdan çıkarabilirsiniz; soru veritabanında kayıtlı kalır."
            );
        }

        questionRepository.delete(question);
    }

    // ==========================================================
    // 2) EXAM (SINAV) İŞLEMLERİ
    // ==========================================================
    @Transactional
    public Exam createExam(
            String title,
            String description,
            int durationMinutes,
            LocalDateTime startAt,
            LocalDateTime endAt,
            User teacher
    ) {
        requireTeacher(teacher);

        if (title == null || title.trim().isEmpty()) throw new IllegalArgumentException("Sınav başlığı boş olamaz");
        validateExamTimes(startAt, endAt, durationMinutes);

        Exam exam = new Exam(title, description, durationMinutes, startAt, endAt, teacher);
        return examRepository.save(exam);
    }

    @Transactional(readOnly = true)
    public List<Exam> listMyExams(User teacher) {
        requireTeacher(teacher);
        return examRepository.findByCreatedById(teacher.getId());
    }

    @Transactional
    public void deleteExam(Long examId, User teacher) {
        requireTeacher(teacher);
        if (examId == null) throw new IllegalArgumentException("examId boş olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());
        examRepository.delete(exam);
    }

    // ==========================================================
    // 3) EXAM ↔ QUESTION
    // ==========================================================
    @Transactional
    public ExamQuestion addQuestionToExam(Long examId, Long questionId, int points, int orderIndex, User teacher) {

        requireTeacher(teacher);

        if (examId == null || questionId == null) throw new IllegalArgumentException("examId/questionId boş olamaz");
        if (points <= 0) throw new IllegalArgumentException("points 0 veya negatif olamaz");
        if (orderIndex <= 0) throw new IllegalArgumentException("orderIndex 0 veya negatif olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());

        if (exam.getStatus() == ExamStatus.PUBLISHED) {
            throw new RuntimeException("Yayınlanmış sınava soru eklenemez (önce taslak olmalı)");
        }

        Question question = questionRepository.findById(questionId)
                .orElseThrow(() -> new RuntimeException("Soru bulunamadı: id=" + questionId));

        ensureOwnership(teacher, question.getCreatedBy());

        boolean alreadyExists = examQuestionRepository
                .findByExamIdAndQuestionId(examId, questionId)
                .isPresent();

        if (alreadyExists) throw new RuntimeException("Bu soru zaten bu sınava eklenmiş");

        ExamQuestion examQuestion = new ExamQuestion(exam, question, points, orderIndex);
        return examQuestionRepository.save(examQuestion);
    }

    @Transactional
    public void removeQuestionFromExam(Long examId, Long questionId, User teacher) {

        requireTeacher(teacher);

        if (examId == null || questionId == null) throw new IllegalArgumentException("examId/questionId boş olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());

        if (exam.getStatus() == ExamStatus.PUBLISHED) {
            throw new RuntimeException("Yayınlanmış sınavdan soru çıkarılamaz");
        }

        ExamQuestion eq = examQuestionRepository.findByExamIdAndQuestionId(examId, questionId)
                .orElseThrow(() -> new RuntimeException("Bu sınavda böyle bir soru yok"));

        examQuestionRepository.delete(eq);
    }

    @Transactional(readOnly = true)
    public List<ExamQuestion> listExamQuestions(Long examId, User teacher) {

        requireTeacher(teacher);
        if (examId == null) throw new IllegalArgumentException("examId boş olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());

        return examQuestionRepository.findByExamId(examId);
    }

    // ==========================================================
    // 4) EXAM STATUS
    // ==========================================================
    @Transactional
    public Exam publishExam(Long examId, User teacher) {

        requireTeacher(teacher);
        if (examId == null) throw new IllegalArgumentException("examId boş olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());

        if (exam.getStatus() != ExamStatus.DRAFT) throw new RuntimeException("Sadece DRAFT sınav yayınlanabilir");

        List<ExamQuestion> eqList = examQuestionRepository.findByExamId(examId);
        if (eqList.isEmpty()) throw new RuntimeException("Soru eklenmeden sınav yayınlanamaz");

        validateExamTimes(exam.getStartAt(), exam.getEndAt(), exam.getDurationMinutes());

        exam.setStatus(ExamStatus.PUBLISHED);
        return examRepository.save(exam);
    }

    @Transactional
    public Exam closeExam(Long examId, User teacher) {

        requireTeacher(teacher);
        if (examId == null) throw new IllegalArgumentException("examId boş olamaz");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Sınav bulunamadı: id=" + examId));

        ensureOwnership(teacher, exam.getCreatedBy());

        exam.setStatus(ExamStatus.CLOSED);
        return examRepository.save(exam);
    }
}