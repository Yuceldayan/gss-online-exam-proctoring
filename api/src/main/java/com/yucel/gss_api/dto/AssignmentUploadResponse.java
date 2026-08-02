package com.yucel.gss_api.dto;

import java.util.List;

public class AssignmentUploadResponse {
    private int addedCount;
    private int alreadyAssignedCount;
    private List<String> notFoundUsernames;

    public AssignmentUploadResponse() {}

    public AssignmentUploadResponse(int addedCount, int alreadyAssignedCount, List<String> notFoundUsernames) {
        this.addedCount = addedCount;
        this.alreadyAssignedCount = alreadyAssignedCount;
        this.notFoundUsernames = notFoundUsernames;
    }

    public int getAddedCount() { return addedCount; }
    public void setAddedCount(int addedCount) { this.addedCount = addedCount; }

    public int getAlreadyAssignedCount() { return alreadyAssignedCount; }
    public void setAlreadyAssignedCount(int alreadyAssignedCount) { this.alreadyAssignedCount = alreadyAssignedCount; }

    public List<String> getNotFoundUsernames() { return notFoundUsernames; }
    public void setNotFoundUsernames(List<String> notFoundUsernames) { this.notFoundUsernames = notFoundUsernames; }
}
