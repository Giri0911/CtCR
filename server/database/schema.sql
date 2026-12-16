IF OBJECT_ID(N'dbo.Signups', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Signups
    (
        SignupId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Signups PRIMARY KEY,
        AccountType NVARCHAR(20) NOT NULL,
        OrganizationName NVARCHAR(200) NOT NULL,
        Email NVARCHAR(320) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        Location NVARCHAR(200) NOT NULL,
        CollegeTier NVARCHAR(20) NULL,
        GeoLocation NVARCHAR(200) NULL,
        Industry NVARCHAR(150) NULL,
        AccountStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_Signups_Status DEFAULT N'active',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Signups_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_Signups_Email UNIQUE (Email),
        CONSTRAINT CK_Signups_AccountType CHECK (AccountType IN (N'college', N'company')),
        CONSTRAINT CK_Signups_Status CHECK (AccountStatus IN (N'active', N'suspended'))
    );
END;

IF OBJECT_ID(N'dbo.AdminAuditLog', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AdminAuditLog
    (
        AdminAuditLogId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AdminAuditLog PRIMARY KEY,
        AdminEmail NVARCHAR(320) NOT NULL,
        Action NVARCHAR(80) NOT NULL,
        EntityType NVARCHAR(80) NOT NULL,
        EntityId NVARCHAR(100) NULL,
        Reason NVARCHAR(1000) NULL,
        DetailsJson NVARCHAR(MAX) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_AdminAuditLog_CreatedAt DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.UserNotifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserNotifications
    (
        UserNotificationId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserNotifications PRIMARY KEY,
        RecipientEmail NVARCHAR(320) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Message NVARCHAR(1000) NOT NULL,
        TargetPath NVARCHAR(500) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_UserNotifications_CreatedAt DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_UserNotifications_RecipientCreated' AND object_id = OBJECT_ID(N'dbo.UserNotifications'))
    CREATE INDEX IX_UserNotifications_RecipientCreated ON dbo.UserNotifications (RecipientEmail, CreatedAt DESC);

IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetTokens
    (
        ResetTokenId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PasswordResetTokens PRIMARY KEY,
        SignupId INT NOT NULL,
        TokenHash NVARCHAR(64) NOT NULL,
        ExpiresAt DATETIME2(0) NOT NULL,
        UsedAt DATETIME2(0) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_PasswordResetTokens_Signups FOREIGN KEY (SignupId)
            REFERENCES dbo.Signups (SignupId) ON DELETE CASCADE,
        CONSTRAINT UQ_PasswordResetTokens_Hash UNIQUE (TokenHash)
    );
END;

IF OBJECT_ID(N'dbo.Opportunities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Opportunities
    (
        OpportunityId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Opportunities PRIMARY KEY,
        ExternalId NVARCHAR(100) NULL,
        OpportunityType NVARCHAR(20) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        Location NVARCHAR(200) NOT NULL,
        WorkMode NVARCHAR(50) NULL,
        Openings INT NOT NULL CONSTRAINT DF_Opportunities_Openings DEFAULT 1,
        Salary NVARCHAR(100) NULL,
        Duration NVARCHAR(100) NULL,
        Description NVARCHAR(MAX) NULL,
        Eligibility NVARCHAR(MAX) NULL,
        SkillsJson NVARCHAR(MAX) NULL,
        ExpiryDate DATE NULL,
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_Opportunities_Status DEFAULT N'pending',
        IsVerified BIT NOT NULL CONSTRAINT DF_Opportunities_IsVerified DEFAULT 0,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Opportunities_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_Opportunities_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_Opportunities_Type CHECK (OpportunityType IN (N'Job', N'Internship', N'Part-Time', N'Freelance')),
        CONSTRAINT CK_Opportunities_Status CHECK (Status IN (N'pending', N'verified', N'rejected', N'closed')),
        CONSTRAINT CK_Opportunities_Openings CHECK (Openings > 0)
    );
END;

IF EXISTS
(
    SELECT 1
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Opportunities')
      AND name = N'CK_Opportunities_Type'
      AND (definition NOT LIKE N'%Part-Time%' OR definition NOT LIKE N'%Freelance%')
)
BEGIN
    ALTER TABLE dbo.Opportunities DROP CONSTRAINT CK_Opportunities_Type;
END;

IF NOT EXISTS
(
    SELECT 1
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Opportunities')
      AND name = N'CK_Opportunities_Type'
)
BEGIN
    ALTER TABLE dbo.Opportunities
      ADD CONSTRAINT CK_Opportunities_Type
      CHECK (OpportunityType IN (N'Job', N'Internship', N'Part-Time', N'Freelance'));
END;

IF OBJECT_ID(N'dbo.DriveRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DriveRequests
    (
        DriveRequestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DriveRequests PRIMARY KEY,
        CompanyName NVARCHAR(200) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        DriveDate DATE NOT NULL,
        ExpectedStudents INT NOT NULL,
        Message NVARCHAR(2000) NULL,
        AdminStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_DriveRequests_AdminStatus DEFAULT N'pending',
        RequestStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_DriveRequests_RequestStatus DEFAULT N'pending',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveRequests_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveRequests_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_DriveRequests_AdminStatus CHECK (AdminStatus IN (N'pending', N'approved', N'rejected')),
        CONSTRAINT CK_DriveRequests_RequestStatus CHECK (RequestStatus IN (N'pending', N'accepted', N'rejected'))
    );
END;

IF OBJECT_ID(N'dbo.CompanyReviews', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CompanyReviews
    (
        CompanyReviewId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CompanyReviews PRIMARY KEY,
        DriveRequestId INT NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        Rating TINYINT NOT NULL,
        Feedback NVARCHAR(1000) NULL,
        SubmittedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CompanyReviews_SubmittedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_CompanyReviews_DriveRequests FOREIGN KEY (DriveRequestId)
            REFERENCES dbo.DriveRequests (DriveRequestId) ON DELETE CASCADE,
        CONSTRAINT UQ_CompanyReviews_DriveRequest UNIQUE (DriveRequestId),
        CONSTRAINT CK_CompanyReviews_Rating CHECK (Rating BETWEEN 1 AND 5)
    );
END;

IF OBJECT_ID(N'dbo.DriveMessages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DriveMessages
    (
        DriveMessageId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DriveMessages PRIMARY KEY,
        DriveRequestId INT NOT NULL,
        AuthorEmail NVARCHAR(320) NOT NULL,
        AuthorType NVARCHAR(20) NOT NULL,
        AuthorName NVARCHAR(200) NOT NULL,
        MessageText NVARCHAR(2000) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveMessages_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_DriveMessages_DriveRequests FOREIGN KEY (DriveRequestId)
            REFERENCES dbo.DriveRequests (DriveRequestId) ON DELETE CASCADE,
        CONSTRAINT CK_DriveMessages_AuthorType CHECK (AuthorType IN (N'college', N'company'))
    );
END;

IF OBJECT_ID(N'dbo.DriveMeetings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DriveMeetings
    (
        DriveMeetingId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DriveMeetings PRIMARY KEY,
        DriveRequestId INT NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        StartsAt DATETIME2(0) NOT NULL,
        DurationMinutes SMALLINT NOT NULL,
        Location NVARCHAR(500) NULL,
        MeetingUrl NVARCHAR(1000) NULL,
        ScheduledByEmail NVARCHAR(320) NOT NULL,
        ScheduledByType NVARCHAR(20) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveMeetings_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_DriveMeetings_DriveRequests FOREIGN KEY (DriveRequestId)
            REFERENCES dbo.DriveRequests (DriveRequestId) ON DELETE CASCADE,
        CONSTRAINT CK_DriveMeetings_Duration CHECK (DurationMinutes BETWEEN 15 AND 480),
        CONSTRAINT CK_DriveMeetings_ScheduledByType CHECK (ScheduledByType IN (N'college', N'company')),
        CONSTRAINT CK_DriveMeetings_Location CHECK (Location IS NOT NULL OR MeetingUrl IS NOT NULL)
    );
END;

IF OBJECT_ID(N'dbo.DriveRecruitmentRounds', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DriveRecruitmentRounds
    (
        DriveRecruitmentRoundId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DriveRecruitmentRounds PRIMARY KEY,
        DriveRequestId INT NOT NULL,
        RoundNumber SMALLINT NOT NULL,
        RoundName NVARCHAR(150) NOT NULL,
        RoundDate DATE NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_DriveRecruitmentRounds_Status DEFAULT N'planned',
        CandidatesCount INT NOT NULL CONSTRAINT DF_DriveRecruitmentRounds_Candidates DEFAULT 0,
        SelectedCount INT NOT NULL CONSTRAINT DF_DriveRecruitmentRounds_Selected DEFAULT 0,
        Notes NVARCHAR(1000) NULL,
        UpdatedByEmail NVARCHAR(320) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveRecruitmentRounds_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DriveRecruitmentRounds_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_DriveRecruitmentRounds_DriveRequests FOREIGN KEY (DriveRequestId)
            REFERENCES dbo.DriveRequests (DriveRequestId) ON DELETE CASCADE,
        CONSTRAINT UQ_DriveRecruitmentRounds_DriveRound UNIQUE (DriveRequestId, RoundNumber),
        CONSTRAINT CK_DriveRecruitmentRounds_Number CHECK (RoundNumber BETWEEN 1 AND 30),
        CONSTRAINT CK_DriveRecruitmentRounds_Status CHECK (Status IN (N'planned', N'in_progress', N'completed')),
        CONSTRAINT CK_DriveRecruitmentRounds_Candidates CHECK (CandidatesCount >= 0),
        CONSTRAINT CK_DriveRecruitmentRounds_Selected CHECK (SelectedCount >= 0 AND SelectedCount <= CandidatesCount)
    );
END;

IF OBJECT_ID(N'dbo.IndustryEvents', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.IndustryEvents
    (
        IndustryEventId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IndustryEvents PRIMARY KEY,
        OrganizerEmail NVARCHAR(320) NOT NULL,
        OrganizerName NVARCHAR(200) NOT NULL,
        EventType NVARCHAR(30) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(3000) NOT NULL,
        StartsAt DATETIME2(0) NOT NULL,
        EndsAt DATETIME2(0) NOT NULL,
        RegistrationDeadline DATE NOT NULL,
        Location NVARCHAR(500) NULL,
        MeetingUrl NVARCHAR(1000) NULL,
        EventStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_IndustryEvents_Status DEFAULT N'published',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IndustryEvents_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_IndustryEvents_Type CHECK (EventType IN (N'workshop', N'webinar', N'guest_lecture', N'seminar', N'hackathon')),
        CONSTRAINT CK_IndustryEvents_Status CHECK (EventStatus IN (N'published', N'cancelled')),
        CONSTRAINT CK_IndustryEvents_Time CHECK (EndsAt > StartsAt),
        CONSTRAINT CK_IndustryEvents_Location CHECK (Location IS NOT NULL OR MeetingUrl IS NOT NULL)
    );
END;

IF OBJECT_ID(N'dbo.EventRegistrations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EventRegistrations
    (
        EventRegistrationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EventRegistrations PRIMARY KEY,
        IndustryEventId INT NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        StudentCount INT NOT NULL,
        AttendanceCount INT NULL,
        RegisteredAt DATETIME2(0) NOT NULL CONSTRAINT DF_EventRegistrations_RegisteredAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_EventRegistrations_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_EventRegistrations_Events FOREIGN KEY (IndustryEventId)
            REFERENCES dbo.IndustryEvents (IndustryEventId) ON DELETE CASCADE,
        CONSTRAINT UQ_EventRegistrations_EventCollege UNIQUE (IndustryEventId, CollegeEmail),
        CONSTRAINT CK_EventRegistrations_StudentCount CHECK (StudentCount BETWEEN 1 AND 100000),
        CONSTRAINT CK_EventRegistrations_Attendance CHECK (AttendanceCount IS NULL OR AttendanceCount BETWEEN 0 AND StudentCount)
    );
END;

IF OBJECT_ID(N'dbo.EventSubmissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EventSubmissions
    (
        EventSubmissionId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EventSubmissions PRIMARY KEY,
        IndustryEventId INT NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        TeamName NVARCHAR(120) NOT NULL,
        ProjectTitle NVARCHAR(200) NOT NULL,
        Description NVARCHAR(2000) NOT NULL,
        ProjectUrl NVARCHAR(1000) NULL,
        Score DECIMAL(5,2) NULL,
        JudgeFeedback NVARCHAR(1000) NULL,
        SubmissionStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_EventSubmissions_Status DEFAULT N'submitted',
        SubmittedAt DATETIME2(0) NOT NULL CONSTRAINT DF_EventSubmissions_SubmittedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_EventSubmissions_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_EventSubmissions_Events FOREIGN KEY (IndustryEventId)
            REFERENCES dbo.IndustryEvents (IndustryEventId) ON DELETE CASCADE,
        CONSTRAINT UQ_EventSubmissions_EventCollegeTeam UNIQUE (IndustryEventId, CollegeEmail, TeamName),
        CONSTRAINT CK_EventSubmissions_Score CHECK (Score IS NULL OR Score BETWEEN 0 AND 100),
        CONSTRAINT CK_EventSubmissions_Status CHECK (SubmissionStatus IN (N'submitted', N'shortlisted', N'winner'))
    );
END;

IF OBJECT_ID(N'dbo.CompanyIndustryProjects', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CompanyIndustryProjects
    (
        IndustryProjectId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CompanyIndustryProjects PRIMARY KEY,
        CompanyEmail NVARCHAR(320) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(3000) NOT NULL,
        ProjectCategory NVARCHAR(40) NOT NULL,
        RequiredSkills NVARCHAR(1000) NULL,
        Duration NVARCHAR(120) NULL,
        TargetDate DATE NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_CompanyIndustryProjects_Status DEFAULT N'open',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CompanyIndustryProjects_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CompanyIndustryProjects_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_CompanyIndustryProjects_Category CHECK
            (ProjectCategory IN (N'Software & Product', N'Data & AI', N'Engineering', N'Research', N'Sustainability', N'Other')),
        CONSTRAINT CK_CompanyIndustryProjects_Status CHECK (Status IN (N'open', N'in_progress', N'completed', N'cancelled'))
    );
END;

IF OBJECT_ID(N'dbo.IndustryProjectInterests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.IndustryProjectInterests
    (
        IndustryProjectInterestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IndustryProjectInterests PRIMARY KEY,
        IndustryProjectId INT NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        ContactName NVARCHAR(150) NOT NULL,
        StudentCount INT NOT NULL,
        Message NVARCHAR(1500) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_IndustryProjectInterests_Status DEFAULT N'pending',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IndustryProjectInterests_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IndustryProjectInterests_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_IndustryProjectInterests_Project FOREIGN KEY (IndustryProjectId)
            REFERENCES dbo.CompanyIndustryProjects (IndustryProjectId) ON DELETE CASCADE,
        CONSTRAINT UQ_IndustryProjectInterests_ProjectCollege UNIQUE (IndustryProjectId, CollegeEmail),
        CONSTRAINT CK_IndustryProjectInterests_StudentCount CHECK (StudentCount BETWEEN 1 AND 100000),
        CONSTRAINT CK_IndustryProjectInterests_Status CHECK (Status IN (N'pending', N'accepted', N'declined', N'withdrawn'))
    );
END;

IF OBJECT_ID(N'dbo.IndustryProjectProgressUpdates', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.IndustryProjectProgressUpdates
    (
        IndustryProjectProgressUpdateId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IndustryProjectProgressUpdates PRIMARY KEY,
        IndustryProjectId INT NOT NULL,
        AuthorEmail NVARCHAR(320) NOT NULL,
        AuthorType NVARCHAR(20) NOT NULL,
        OrganizationName NVARCHAR(200) NOT NULL,
        ProgressNote NVARCHAR(2500) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IndustryProjectProgressUpdates_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_IndustryProjectProgressUpdates_Project FOREIGN KEY (IndustryProjectId)
            REFERENCES dbo.CompanyIndustryProjects (IndustryProjectId) ON DELETE CASCADE,
        CONSTRAINT CK_IndustryProjectProgressUpdates_AuthorType CHECK (AuthorType IN (N'college', N'company'))
    );
END;

IF OBJECT_ID(N'dbo.IndustryProjectCompletionRecords', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.IndustryProjectCompletionRecords
    (
        IndustryProjectCompletionRecordId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_IndustryProjectCompletionRecords PRIMARY KEY,
        IndustryProjectId INT NOT NULL,
        Summary NVARCHAR(2500) NOT NULL,
        CompletedByEmail NVARCHAR(320) NOT NULL,
        CompletedByType NVARCHAR(20) NOT NULL,
        CompletedAt DATETIME2(0) NOT NULL CONSTRAINT DF_IndustryProjectCompletionRecords_CompletedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_IndustryProjectCompletionRecords_Project FOREIGN KEY (IndustryProjectId)
            REFERENCES dbo.CompanyIndustryProjects (IndustryProjectId) ON DELETE CASCADE,
        CONSTRAINT UQ_IndustryProjectCompletionRecords_Project UNIQUE (IndustryProjectId),
        CONSTRAINT CK_IndustryProjectCompletionRecords_Type CHECK (CompletedByType IN (N'college', N'company'))
    );
END;

IF OBJECT_ID(N'dbo.StudentPassports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentPassports
    (
        StudentPassportId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StudentPassports PRIMARY KEY,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        StudentName NVARCHAR(150) NOT NULL,
        StudentNumber NVARCHAR(100) NULL,
        ProgramName NVARCHAR(150) NOT NULL,
        GraduationYear SMALLINT NOT NULL,
        CGPA DECIMAL(4,2) NULL,
        ResumeUrl NVARCHAR(1000) NULL,
        PlacementStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_StudentPassports_PlacementStatus DEFAULT N'not_placed',
        Bio NVARCHAR(1000) NULL,
        TechnicalSkillsJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_StudentPassports_TechnicalSkills DEFAULT N'[]',
        SoftSkillsJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_StudentPassports_SoftSkills DEFAULT N'[]',
        ProjectsJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_StudentPassports_Projects DEFAULT N'[]',
        IsPublic BIT NOT NULL CONSTRAINT DF_StudentPassports_IsPublic DEFAULT 0,
        PublicCode NVARCHAR(36) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentPassports_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentPassports_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_StudentPassports_PublicCode UNIQUE (PublicCode),
        CONSTRAINT CK_StudentPassports_GraduationYear CHECK (GraduationYear BETWEEN 2000 AND 2100),
        CONSTRAINT CK_StudentPassports_CGPA CHECK (CGPA IS NULL OR CGPA BETWEEN 0 AND 10),
        CONSTRAINT CK_StudentPassports_PlacementStatus CHECK (PlacementStatus IN (N'not_placed', N'in_process', N'placed', N'higher_studies', N'not_seeking')),
        CONSTRAINT CK_StudentPassports_Json CHECK (
            ISJSON(TechnicalSkillsJson) = 1 AND ISJSON(SoftSkillsJson) = 1 AND ISJSON(ProjectsJson) = 1
        )
    );
END;

IF COL_LENGTH(N'dbo.StudentPassports', N'StudentNumber') IS NULL
    ALTER TABLE dbo.StudentPassports ADD StudentNumber NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.StudentPassports', N'CGPA') IS NULL
    ALTER TABLE dbo.StudentPassports ADD CGPA DECIMAL(4,2) NULL;
IF COL_LENGTH(N'dbo.StudentPassports', N'ResumeUrl') IS NULL
    ALTER TABLE dbo.StudentPassports ADD ResumeUrl NVARCHAR(1000) NULL;
IF COL_LENGTH(N'dbo.StudentPassports', N'PlacementStatus') IS NULL
    ALTER TABLE dbo.StudentPassports ADD PlacementStatus NVARCHAR(30) NOT NULL
        CONSTRAINT DF_StudentPassports_PlacementStatus DEFAULT N'not_placed' WITH VALUES;
IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_StudentPassports_CGPA'
      AND parent_object_id = OBJECT_ID(N'dbo.StudentPassports')
)
    ALTER TABLE dbo.StudentPassports ADD CONSTRAINT CK_StudentPassports_CGPA
        CHECK (CGPA IS NULL OR CGPA BETWEEN 0 AND 10);
IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_StudentPassports_PlacementStatus'
      AND parent_object_id = OBJECT_ID(N'dbo.StudentPassports')
)
    ALTER TABLE dbo.StudentPassports ADD CONSTRAINT CK_StudentPassports_PlacementStatus
        CHECK (PlacementStatus IN (N'not_placed', N'in_process', N'placed', N'higher_studies', N'not_seeking'));

IF OBJECT_ID(N'dbo.StudentCertificates', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentCertificates
    (
        StudentCertificateId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StudentCertificates PRIMARY KEY,
        StudentPassportId INT NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Issuer NVARCHAR(200) NOT NULL,
        IssueDate DATE NOT NULL,
        CredentialId NVARCHAR(150) NULL,
        FileName NVARCHAR(260) NOT NULL,
        ContentType NVARCHAR(100) NOT NULL,
        FileSizeBytes INT NOT NULL,
        DocumentDataUrl NVARCHAR(MAX) NOT NULL,
        VerificationCode NVARCHAR(36) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentCertificates_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_StudentCertificates_Passports FOREIGN KEY (StudentPassportId)
            REFERENCES dbo.StudentPassports (StudentPassportId) ON DELETE CASCADE,
        CONSTRAINT UQ_StudentCertificates_VerificationCode UNIQUE (VerificationCode),
        CONSTRAINT CK_StudentCertificates_FileSize CHECK (FileSizeBytes BETWEEN 1 AND 307200),
        CONSTRAINT CK_StudentCertificates_ContentType CHECK (ContentType IN (N'application/pdf', N'image/jpeg', N'image/png'))
    );
END;

IF OBJECT_ID(N'dbo.OpportunityApplications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OpportunityApplications
    (
        OpportunityApplicationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OpportunityApplications PRIMARY KEY,
        OpportunityExternalId NVARCHAR(100) NOT NULL,
        StudentPassportId INT NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        CompanyEmail NVARCHAR(320) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_OpportunityApplications_Status DEFAULT N'submitted',
        AppliedAt DATETIME2(0) NOT NULL CONSTRAINT DF_OpportunityApplications_AppliedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_OpportunityApplications_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_OpportunityApplications_Passports FOREIGN KEY (StudentPassportId)
            REFERENCES dbo.StudentPassports (StudentPassportId) ON DELETE CASCADE,
        CONSTRAINT UQ_OpportunityApplications_StudentOpportunity UNIQUE (StudentPassportId, OpportunityExternalId),
        CONSTRAINT CK_OpportunityApplications_Status CHECK (Status IN (N'submitted', N'reviewing', N'shortlisted', N'rejected', N'accepted'))
    );
END;

IF OBJECT_ID(N'dbo.StudentAssessmentAttempts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentAssessmentAttempts
    (
        StudentAssessmentAttemptId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StudentAssessmentAttempts PRIMARY KEY,
        StudentPassportId INT NOT NULL,
        AssessmentType NVARCHAR(30) NOT NULL,
        Score SMALLINT NOT NULL,
        TotalQuestions SMALLINT NOT NULL,
        AnswersJson NVARCHAR(MAX) NOT NULL,
        MissedSkillsJson NVARCHAR(MAX) NOT NULL,
        CompletedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentAssessmentAttempts_CompletedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_StudentAssessmentAttempts_Passports FOREIGN KEY (StudentPassportId)
            REFERENCES dbo.StudentPassports (StudentPassportId) ON DELETE CASCADE,
        CONSTRAINT CK_StudentAssessmentAttempts_Type CHECK (AssessmentType IN (N'technical', N'aptitude')),
        CONSTRAINT CK_StudentAssessmentAttempts_Score CHECK (Score BETWEEN 0 AND TotalQuestions),
        CONSTRAINT CK_StudentAssessmentAttempts_Json CHECK (ISJSON(AnswersJson) = 1 AND ISJSON(MissedSkillsJson) = 1)
    );
END;

IF OBJECT_ID(N'dbo.StudentInternships', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentInternships
    (
        StudentInternshipId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StudentInternships PRIMARY KEY,
        StudentPassportId INT NOT NULL,
        CompanyEmail NVARCHAR(320) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        InternshipTitle NVARCHAR(200) NOT NULL,
        MentorName NVARCHAR(150) NOT NULL,
        StartDate DATE NOT NULL,
        EndDate DATE NOT NULL,
        Goals NVARCHAR(1000) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_StudentInternships_Status DEFAULT N'planned',
        ProgressPercent TINYINT NOT NULL CONSTRAINT DF_StudentInternships_Progress DEFAULT 0,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentInternships_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentInternships_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CompletedAt DATETIME2(0) NULL,
        CONSTRAINT FK_StudentInternships_Passports FOREIGN KEY (StudentPassportId)
            REFERENCES dbo.StudentPassports (StudentPassportId) ON DELETE CASCADE,
        CONSTRAINT CK_StudentInternships_Status CHECK (Status IN (N'planned', N'in_progress', N'completed', N'withdrawn')),
        CONSTRAINT CK_StudentInternships_Progress CHECK (ProgressPercent BETWEEN 0 AND 100),
        CONSTRAINT CK_StudentInternships_Dates CHECK (EndDate >= StartDate)
    );
END;

IF OBJECT_ID(N'dbo.StudentInternshipReports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentInternshipReports
    (
        StudentInternshipReportId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StudentInternshipReports PRIMARY KEY,
        StudentInternshipId INT NOT NULL,
        AuthorEmail NVARCHAR(320) NOT NULL,
        AuthorType NVARCHAR(20) NOT NULL,
        ProgressPercent TINYINT NOT NULL,
        Summary NVARCHAR(1500) NOT NULL,
        MentorFeedback NVARCHAR(1000) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_StudentInternshipReports_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_StudentInternshipReports_Internships FOREIGN KEY (StudentInternshipId)
            REFERENCES dbo.StudentInternships (StudentInternshipId) ON DELETE CASCADE,
        CONSTRAINT CK_StudentInternshipReports_AuthorType CHECK (AuthorType IN (N'college', N'company')),
        CONSTRAINT CK_StudentInternshipReports_Progress CHECK (ProgressPercent BETWEEN 0 AND 100)
    );
END;

IF OBJECT_ID(N'dbo.CompanyMentors', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CompanyMentors
    (
        CompanyMentorId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CompanyMentors PRIMARY KEY,
        CompanyEmail NVARCHAR(320) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        MentorName NVARCHAR(150) NOT NULL,
        JobTitle NVARCHAR(150) NOT NULL,
        ExpertiseJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_CompanyMentors_Expertise DEFAULT N'[]',
        Bio NVARCHAR(1000) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_CompanyMentors_IsActive DEFAULT 1,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CompanyMentors_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_CompanyMentors_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_CompanyMentors_CompanyMentor UNIQUE (CompanyEmail, MentorName),
        CONSTRAINT CK_CompanyMentors_Expertise CHECK (ISJSON(ExpertiseJson) = 1)
    );
END;

IF OBJECT_ID(N'dbo.MentorshipRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.MentorshipRequests
    (
        MentorshipRequestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MentorshipRequests PRIMARY KEY,
        CompanyMentorId INT NOT NULL,
        StudentPassportId INT NOT NULL,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        RequestMessage NVARCHAR(1500) NULL,
        RequestStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_MentorshipRequests_Status DEFAULT N'pending',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MentorshipRequests_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MentorshipRequests_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_MentorshipRequests_Mentors FOREIGN KEY (CompanyMentorId)
            REFERENCES dbo.CompanyMentors (CompanyMentorId) ON DELETE CASCADE,
        CONSTRAINT FK_MentorshipRequests_Passports FOREIGN KEY (StudentPassportId)
            REFERENCES dbo.StudentPassports (StudentPassportId) ON DELETE CASCADE,
        CONSTRAINT CK_MentorshipRequests_Status CHECK (RequestStatus IN (N'pending', N'accepted', N'rejected', N'completed', N'cancelled'))
    );
END;

IF OBJECT_ID(N'dbo.MentorshipSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.MentorshipSessions
    (
        MentorshipSessionId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MentorshipSessions PRIMARY KEY,
        MentorshipRequestId INT NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        StartsAt DATETIME2(0) NOT NULL,
        DurationMinutes SMALLINT NOT NULL,
        Location NVARCHAR(500) NULL,
        MeetingUrl NVARCHAR(1000) NULL,
        ScheduledByEmail NVARCHAR(320) NOT NULL,
        ScheduledByType NVARCHAR(20) NOT NULL,
        CollegeFeedback NVARCHAR(1000) NULL,
        CompanyFeedback NVARCHAR(1000) NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MentorshipSessions_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_MentorshipSessions_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_MentorshipSessions_Requests FOREIGN KEY (MentorshipRequestId)
            REFERENCES dbo.MentorshipRequests (MentorshipRequestId) ON DELETE CASCADE,
        CONSTRAINT CK_MentorshipSessions_Duration CHECK (DurationMinutes BETWEEN 15 AND 240),
        CONSTRAINT CK_MentorshipSessions_Scheduler CHECK (ScheduledByType IN (N'college', N'company')),
        CONSTRAINT CK_MentorshipSessions_Location CHECK (Location IS NOT NULL OR MeetingUrl IS NOT NULL)
    );
END;

IF OBJECT_ID(N'dbo.FacultyIndustryCollaborations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FacultyIndustryCollaborations
    (
        FacultyIndustryCollaborationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FacultyIndustryCollaborations PRIMARY KEY,
        CollaborationType NVARCHAR(40) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(2000) NOT NULL,
        OrganizerType NVARCHAR(20) NOT NULL,
        OrganizerEmail NVARCHAR(320) NOT NULL,
        OrganizationName NVARCHAR(200) NOT NULL,
        ContactName NVARCHAR(150) NOT NULL,
        PreferredDate DATE NULL,
        Duration NVARCHAR(120) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborations_Status DEFAULT N'open',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborations_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborations_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_FacultyIndustryCollaborations_Type CHECK
            (CollaborationType IN (N'Faculty Development', N'Industry Training', N'Research Collaboration', N'Sponsored Work', N'Guest Lecture')),
        CONSTRAINT CK_FacultyIndustryCollaborations_Organizer CHECK (OrganizerType IN (N'college', N'company')),
        CONSTRAINT CK_FacultyIndustryCollaborations_Status CHECK (Status IN (N'open', N'in_progress', N'completed', N'cancelled'))
    );
END;

IF OBJECT_ID(N'dbo.FacultyIndustryCollaborationResponses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FacultyIndustryCollaborationResponses
    (
        FacultyIndustryCollaborationResponseId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FacultyIndustryCollaborationResponses PRIMARY KEY,
        FacultyIndustryCollaborationId INT NOT NULL,
        ResponderType NVARCHAR(20) NOT NULL,
        ResponderEmail NVARCHAR(320) NOT NULL,
        ResponderOrganizationName NVARCHAR(200) NOT NULL,
        Message NVARCHAR(1500) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborationResponses_Status DEFAULT N'pending',
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborationResponses_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_FacultyIndustryCollaborationResponses_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_FacultyIndustryCollaborationResponses_Collaborations FOREIGN KEY (FacultyIndustryCollaborationId)
            REFERENCES dbo.FacultyIndustryCollaborations (FacultyIndustryCollaborationId) ON DELETE CASCADE,
        CONSTRAINT UQ_FacultyIndustryCollaborationResponses_Responder
            UNIQUE (FacultyIndustryCollaborationId, ResponderEmail),
        CONSTRAINT CK_FacultyIndustryCollaborationResponses_Responder CHECK (ResponderType IN (N'college', N'company')),
        CONSTRAINT CK_FacultyIndustryCollaborationResponses_Status CHECK (Status IN (N'pending', N'accepted', N'declined', N'withdrawn'))
    );
END;

IF OBJECT_ID(N'dbo.VerificationRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VerificationRequests
    (
        VerificationRequestId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_VerificationRequests PRIMARY KEY,
        AccountType NVARCHAR(20) NOT NULL,
        OrganizationName NVARCHAR(200) NOT NULL,
        ContactEmail NVARCHAR(320) NOT NULL,
        Location NVARCHAR(200) NULL,
        RegistrationNumber NVARCHAR(100) NOT NULL,
        Website NVARCHAR(500) NULL,
        Note NVARCHAR(2000) NULL,
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_VerificationRequests_Status DEFAULT N'pending',
        SubmittedAt DATETIME2(0) NOT NULL CONSTRAINT DF_VerificationRequests_SubmittedAt DEFAULT SYSUTCDATETIME(),
        ReviewedAt DATETIME2(0) NULL,
        CONSTRAINT CK_VerificationRequests_AccountType CHECK (AccountType IN (N'college', N'company')),
        CONSTRAINT CK_VerificationRequests_Status CHECK (Status IN (N'pending', N'approved', N'rejected'))
    );
END;

IF OBJECT_ID(N'dbo.VerificationDocuments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VerificationDocuments
    (
        VerificationDocumentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_VerificationDocuments PRIMARY KEY,
        VerificationRequestId INT NOT NULL,
        FileName NVARCHAR(260) NOT NULL,
        ContentType NVARCHAR(100) NOT NULL,
        FileSizeBytes INT NOT NULL,
        DataUrl NVARCHAR(MAX) NOT NULL,
        CONSTRAINT FK_VerificationDocuments_Requests
            FOREIGN KEY (VerificationRequestId)
            REFERENCES dbo.VerificationRequests (VerificationRequestId)
            ON DELETE CASCADE
    );
END;

IF OBJECT_ID(N'dbo.DigitalMous', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DigitalMous
    (
        DigitalMouId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DigitalMous PRIMARY KEY,
        CollegeEmail NVARCHAR(320) NOT NULL,
        CollegeName NVARCHAR(200) NOT NULL,
        CompanyEmail NVARCHAR(320) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(2000) NULL,
        StartDate DATE NOT NULL,
        EndDate DATE NOT NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_DigitalMous_Status DEFAULT N'pending',
        FileName NVARCHAR(260) NOT NULL,
        ContentType NVARCHAR(100) NOT NULL,
        FileSizeBytes INT NOT NULL,
        DocumentDataUrl NVARCHAR(MAX) NOT NULL,
        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DigitalMous_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_DigitalMous_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_DigitalMous_Status CHECK (Status IN (N'pending', N'active', N'rejected', N'terminated', N'expired')),
        CONSTRAINT CK_DigitalMous_Dates CHECK (EndDate >= StartDate),
        CONSTRAINT CK_DigitalMous_FileSize CHECK (FileSizeBytes BETWEEN 1 AND 524288),
        CONSTRAINT CK_DigitalMous_ContentType CHECK (ContentType IN (N'application/pdf', N'image/jpeg', N'image/png'))
    );
END;

IF OBJECT_ID(N'dbo.OpportunityReports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OpportunityReports
    (
        OpportunityReportId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OpportunityReports PRIMARY KEY,
        OpportunityId INT NOT NULL,
        OpportunityTitle NVARCHAR(200) NOT NULL,
        CompanyName NVARCHAR(200) NOT NULL,
        OpportunityType NVARCHAR(20) NOT NULL,
        ReportedBy NVARCHAR(200) NOT NULL,
        ReporterEmail NVARCHAR(320) NULL,
        Reason NVARCHAR(100) NOT NULL,
        Details NVARCHAR(2000) NULL,
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_OpportunityReports_Status DEFAULT N'pending',
        ReportedAt DATETIME2(0) NOT NULL CONSTRAINT DF_OpportunityReports_ReportedAt DEFAULT SYSUTCDATETIME(),
        ReviewedAt DATETIME2(0) NULL,
        CONSTRAINT CK_OpportunityReports_Status CHECK (Status IN (N'pending', N'reviewed', N'removed', N'dismissed'))
    );
END;

IF OBJECT_ID(N'dbo.OrganizationReports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrganizationReports
    (
        OrganizationReportId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrganizationReports PRIMARY KEY,
        AccountType NVARCHAR(20) NOT NULL,
        OrganizationName NVARCHAR(200) NOT NULL,
        ReportedBy NVARCHAR(200) NOT NULL,
        ReporterEmail NVARCHAR(320) NULL,
        Reason NVARCHAR(100) NOT NULL,
        Details NVARCHAR(2000) NULL,
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_OrganizationReports_Status DEFAULT N'pending',
        ReportedAt DATETIME2(0) NOT NULL CONSTRAINT DF_OrganizationReports_ReportedAt DEFAULT SYSUTCDATETIME(),
        ReviewedAt DATETIME2(0) NULL,
        CONSTRAINT CK_OrganizationReports_AccountType CHECK (AccountType IN (N'college', N'company')),
        CONSTRAINT CK_OrganizationReports_Status CHECK (Status IN (N'pending', N'reviewed', N'dismissed'))
    );
END;

IF OBJECT_ID(N'dbo.SavedOpportunities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SavedOpportunities
    (
        SavedOpportunityId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SavedOpportunities PRIMARY KEY,
        CollegeEmail NVARCHAR(320) NOT NULL,
        OpportunityId INT NOT NULL,
        SavedAt DATETIME2(0) NOT NULL CONSTRAINT DF_SavedOpportunities_SavedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_SavedOpportunities_CollegeOpportunity UNIQUE (CollegeEmail, OpportunityId)
    );
END;

IF OBJECT_ID(N'dbo.NotificationPreferences', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.NotificationPreferences
    (
        NotificationPreferenceId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_NotificationPreferences PRIMARY KEY,
        AccountScope NVARCHAR(30) NOT NULL,
        AccountEmail NVARCHAR(320) NULL,
        ReadNotificationIdsJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_NotificationPreferences_Read DEFAULT N'[]',
        DismissedNotificationIdsJson NVARCHAR(MAX) NOT NULL CONSTRAINT DF_NotificationPreferences_Dismissed DEFAULT N'[]',
        UpdatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_NotificationPreferences_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_NotificationPreferences_ScopeEmail UNIQUE (AccountScope, AccountEmail)
    );
END;

IF COL_LENGTH(N'dbo.DriveRequests', N'ExternalId') IS NULL
    ALTER TABLE dbo.DriveRequests ADD ExternalId NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.VerificationRequests', N'ExternalId') IS NULL
    ALTER TABLE dbo.VerificationRequests ADD ExternalId NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.VerificationRequests', N'DocumentsJson') IS NULL
    ALTER TABLE dbo.VerificationRequests ADD DocumentsJson NVARCHAR(MAX) NULL;
IF COL_LENGTH(N'dbo.OpportunityReports', N'ExternalId') IS NULL
    ALTER TABLE dbo.OpportunityReports ADD ExternalId NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.OrganizationReports', N'ExternalId') IS NULL
    ALTER TABLE dbo.OrganizationReports ADD ExternalId NVARCHAR(100) NULL;

IF OBJECT_ID(N'dbo.Companies', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.Companies', N'Services') IS NULL
        ALTER TABLE dbo.Companies ADD Services NVARCHAR(MAX) NULL;
    IF COL_LENGTH(N'dbo.Companies', N'EmployeeCount') IS NULL
        ALTER TABLE dbo.Companies ADD EmployeeCount INT NULL;
    IF COL_LENGTH(N'dbo.Companies', N'HiringDepartmentsJson') IS NULL
        ALTER TABLE dbo.Companies ADD HiringDepartmentsJson NVARCHAR(MAX) NULL;
    IF COL_LENGTH(N'dbo.Companies', N'FoundedYear') IS NULL
        ALTER TABLE dbo.Companies ADD FoundedYear SMALLINT NULL;
    IF COL_LENGTH(N'dbo.Companies', N'GeoLocation') IS NULL
        ALTER TABLE dbo.Companies ADD GeoLocation NVARCHAR(200) NULL;
END;

IF OBJECT_ID(N'dbo.Colleges', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.Colleges', N'StudentCount') IS NULL
        ALTER TABLE dbo.Colleges ADD StudentCount INT NULL;
    IF COL_LENGTH(N'dbo.Colleges', N'FacultyCount') IS NULL
        ALTER TABLE dbo.Colleges ADD FacultyCount INT NULL;
    IF COL_LENGTH(N'dbo.Colleges', N'ProgramEnrollmentsJson') IS NULL
        ALTER TABLE dbo.Colleges ADD ProgramEnrollmentsJson NVARCHAR(MAX) NULL;
    IF COL_LENGTH(N'dbo.Colleges', N'AcademicPrograms') IS NULL
        ALTER TABLE dbo.Colleges ADD AcademicPrograms NVARCHAR(MAX) NULL;
    IF COL_LENGTH(N'dbo.Colleges', N'PlacementServices') IS NULL
        ALTER TABLE dbo.Colleges ADD PlacementServices NVARCHAR(MAX) NULL;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Opportunities_CompanyStatus' AND object_id = OBJECT_ID(N'dbo.Opportunities'))
    CREATE INDEX IX_Opportunities_CompanyStatus ON dbo.Opportunities (CompanyName, Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Opportunities_TypeExpiry' AND object_id = OBJECT_ID(N'dbo.Opportunities'))
    CREATE INDEX IX_Opportunities_TypeExpiry ON dbo.Opportunities (OpportunityType, ExpiryDate);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DriveRequests_CompanyAdminStatus' AND object_id = OBJECT_ID(N'dbo.DriveRequests'))
    CREATE INDEX IX_DriveRequests_CompanyAdminStatus ON dbo.DriveRequests (CompanyName, AdminStatus);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CompanyReviews_CompanySubmitted' AND object_id = OBJECT_ID(N'dbo.CompanyReviews'))
    CREATE INDEX IX_CompanyReviews_CompanySubmitted ON dbo.CompanyReviews (CompanyName, SubmittedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DriveMessages_RequestCreated' AND object_id = OBJECT_ID(N'dbo.DriveMessages'))
    CREATE INDEX IX_DriveMessages_RequestCreated ON dbo.DriveMessages (DriveRequestId, CreatedAt);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DriveMeetings_RequestStarts' AND object_id = OBJECT_ID(N'dbo.DriveMeetings'))
    CREATE INDEX IX_DriveMeetings_RequestStarts ON dbo.DriveMeetings (DriveRequestId, StartsAt);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IndustryEvents_StatusStarts' AND object_id = OBJECT_ID(N'dbo.IndustryEvents'))
    CREATE INDEX IX_IndustryEvents_StatusStarts ON dbo.IndustryEvents (EventStatus, StartsAt);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EventRegistrations_Event' AND object_id = OBJECT_ID(N'dbo.EventRegistrations'))
    CREATE INDEX IX_EventRegistrations_Event ON dbo.EventRegistrations (IndustryEventId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EventSubmissions_Event' AND object_id = OBJECT_ID(N'dbo.EventSubmissions'))
    CREATE INDEX IX_EventSubmissions_Event ON dbo.EventSubmissions (IndustryEventId, SubmissionStatus);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CompanyIndustryProjects_StatusCreated' AND object_id = OBJECT_ID(N'dbo.CompanyIndustryProjects'))
    CREATE INDEX IX_CompanyIndustryProjects_StatusCreated ON dbo.CompanyIndustryProjects (Status, CreatedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IndustryProjectInterests_ProjectStatus' AND object_id = OBJECT_ID(N'dbo.IndustryProjectInterests'))
    CREATE INDEX IX_IndustryProjectInterests_ProjectStatus ON dbo.IndustryProjectInterests (IndustryProjectId, Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IndustryProjectProgressUpdates_ProjectCreated' AND object_id = OBJECT_ID(N'dbo.IndustryProjectProgressUpdates'))
    CREATE INDEX IX_IndustryProjectProgressUpdates_ProjectCreated
        ON dbo.IndustryProjectProgressUpdates (IndustryProjectId, CreatedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentPassports_CollegePublic' AND object_id = OBJECT_ID(N'dbo.StudentPassports'))
    CREATE INDEX IX_StudentPassports_CollegePublic ON dbo.StudentPassports (CollegeEmail, IsPublic);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OpportunityApplications_CompanyStatus' AND object_id = OBJECT_ID(N'dbo.OpportunityApplications'))
    CREATE INDEX IX_OpportunityApplications_CompanyStatus ON dbo.OpportunityApplications (CompanyEmail, Status, AppliedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OpportunityApplications_College' AND object_id = OBJECT_ID(N'dbo.OpportunityApplications'))
    CREATE INDEX IX_OpportunityApplications_College ON dbo.OpportunityApplications (CollegeEmail, AppliedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentCertificates_Passport' AND object_id = OBJECT_ID(N'dbo.StudentCertificates'))
    CREATE INDEX IX_StudentCertificates_Passport ON dbo.StudentCertificates (StudentPassportId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentAssessmentAttempts_Passport' AND object_id = OBJECT_ID(N'dbo.StudentAssessmentAttempts'))
    CREATE INDEX IX_StudentAssessmentAttempts_Passport ON dbo.StudentAssessmentAttempts (StudentPassportId, CompletedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentInternships_Passport' AND object_id = OBJECT_ID(N'dbo.StudentInternships'))
    CREATE INDEX IX_StudentInternships_Passport ON dbo.StudentInternships (StudentPassportId, Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentInternships_Company' AND object_id = OBJECT_ID(N'dbo.StudentInternships'))
    CREATE INDEX IX_StudentInternships_Company ON dbo.StudentInternships (CompanyEmail, Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StudentInternshipReports_Internship' AND object_id = OBJECT_ID(N'dbo.StudentInternshipReports'))
    CREATE INDEX IX_StudentInternshipReports_Internship ON dbo.StudentInternshipReports (StudentInternshipId, CreatedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CompanyMentors_Active' AND object_id = OBJECT_ID(N'dbo.CompanyMentors'))
    CREATE INDEX IX_CompanyMentors_Active ON dbo.CompanyMentors (IsActive, CompanyName);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MentorshipRequests_Status' AND object_id = OBJECT_ID(N'dbo.MentorshipRequests'))
    CREATE INDEX IX_MentorshipRequests_Status ON dbo.MentorshipRequests (CompanyMentorId, RequestStatus);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MentorshipRequests_OpenMentorStudent' AND object_id = OBJECT_ID(N'dbo.MentorshipRequests'))
    CREATE UNIQUE INDEX UX_MentorshipRequests_OpenMentorStudent
        ON dbo.MentorshipRequests (CompanyMentorId, StudentPassportId)
        WHERE RequestStatus <> N'rejected'
          AND RequestStatus <> N'completed'
          AND RequestStatus <> N'cancelled';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MentorshipSessions_RequestStarts' AND object_id = OBJECT_ID(N'dbo.MentorshipSessions'))
    CREATE INDEX IX_MentorshipSessions_RequestStarts ON dbo.MentorshipSessions (MentorshipRequestId, StartsAt);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FacultyIndustryCollaborations_Status' AND object_id = OBJECT_ID(N'dbo.FacultyIndustryCollaborations'))
    CREATE INDEX IX_FacultyIndustryCollaborations_Status ON dbo.FacultyIndustryCollaborations (Status, CreatedAt DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FacultyIndustryCollaborationResponses_Collaboration' AND object_id = OBJECT_ID(N'dbo.FacultyIndustryCollaborationResponses'))
    CREATE INDEX IX_FacultyIndustryCollaborationResponses_Collaboration
        ON dbo.FacultyIndustryCollaborationResponses (FacultyIndustryCollaborationId, Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_VerificationRequests_Status' AND object_id = OBJECT_ID(N'dbo.VerificationRequests'))
    CREATE INDEX IX_VerificationRequests_Status ON dbo.VerificationRequests (Status, AccountType);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OpportunityReports_Status' AND object_id = OBJECT_ID(N'dbo.OpportunityReports'))
    CREATE INDEX IX_OpportunityReports_Status ON dbo.OpportunityReports (Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OrganizationReports_Status' AND object_id = OBJECT_ID(N'dbo.OrganizationReports'))
    CREATE INDEX IX_OrganizationReports_Status ON dbo.OrganizationReports (Status);
