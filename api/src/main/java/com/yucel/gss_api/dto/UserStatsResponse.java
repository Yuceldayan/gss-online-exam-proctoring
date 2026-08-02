package com.yucel.gss_api.dto;

/**
 * Profil sayfasında gösterilen rol-bazlı istatistikler.
 * 
 * Hangi alanların dolu olduğu role göre değişir:
 *
 * ADMIN için:
 *   - totalUsers, totalAdmins, totalTeachers, totalStudents
 *   - pendingFaceEnrollments
 *   - pendingPasswordResets
 *   - totalExams
 *
 * TEACHER için:
 *   - myExamsTotal, myExamsActive
 *   - myQuestionsTotal
 *
 * STUDENT için:
 *   - myAssignmentsTotal, myAssignmentsCompleted, myAssignmentsPending
 *   - myFaceEnrollmentStatus (PENDING/APPROVED/REJECTED/NONE)
 *
 * Rol için ilgili olmayan alanlar null kalır.
 */
public class UserStatsResponse {

    public String role;

    // ADMIN alanları
    public Long totalUsers;
    public Long totalAdmins;
    public Long totalTeachers;
    public Long totalStudents;
    public Long pendingFaceEnrollments;
    public Long pendingPasswordResets;
    public Long totalExams;

    // TEACHER alanları
    public Long myExamsTotal;
    public Long myExamsActive;
    public Long myQuestionsTotal;

    // STUDENT alanları
    public Long myAssignmentsTotal;
    public Long myAssignmentsCompleted;
    public Long myAssignmentsPending;
    public String myFaceEnrollmentStatus; // PENDING / APPROVED / REJECTED / NONE
}