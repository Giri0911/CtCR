SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
  BEGIN TRANSACTION;

  DECLARE @CollegeEmail NVARCHAR(320), @CollegeName NVARCHAR(200);
  DECLARE @CompanyEmail NVARCHAR(320), @CompanyName NVARCHAR(200);
  DECLARE @ProgramName NVARCHAR(150) = N'Computer Science (DEMO)';
  DECLARE @JobExternalId NVARCHAR(100) = N'demo-campusx-job-v1';
  DECLARE @InternshipExternalId NVARCHAR(100) = N'demo-campusx-internship-v1';
  DECLARE @DriveExternalId NVARCHAR(100) = N'demo-campusx-drive-v1';
  DECLARE @Today DATE = CONVERT(date, SYSUTCDATETIME());
  DECLARE @PassportId INT, @JobOpportunityId INT, @InternshipId INT;
  DECLARE @DriveRequestId INT, @MentorId INT, @MentorshipRequestId INT;
  DECLARE @CollaborationId INT, @ProjectId INT, @EventId INT;

  SELECT TOP (1) @CollegeEmail = c.Email, @CollegeName = c.CollegeName
  FROM dbo.Colleges c
  INNER JOIN dbo.Signups s ON LOWER(s.Email) = LOWER(c.Email)
  WHERE s.AccountType = N'college' AND s.AccountStatus = N'active'
  ORDER BY s.CreatedAt, s.SignupId;

  SELECT TOP (1) @CompanyEmail = c.Email, @CompanyName = c.CompanyName
  FROM dbo.Companies c
  INNER JOIN dbo.Signups s ON LOWER(s.Email) = LOWER(c.Email)
  WHERE s.AccountType = N'company' AND s.AccountStatus = N'active'
  ORDER BY s.CreatedAt, s.SignupId;

  IF @CollegeEmail IS NULL OR @CompanyEmail IS NULL
    THROW 51000, 'Seed demo data requires one active college and one active company account.', 1;

  IF COL_LENGTH(N'dbo.Colleges', N'ProgramEnrollmentsJson') IS NOT NULL
  BEGIN
    DECLARE @ProgramJson NVARCHAR(MAX) = N'{"programName":"Computer Science (DEMO)","studyLevel":"Undergraduate","enrolledStudents":30,"annualIntake":10}';
    UPDATE dbo.Colleges
    SET ProgramEnrollmentsJson = JSON_MODIFY(
      CASE WHEN ISJSON(ProgramEnrollmentsJson) = 1 THEN ProgramEnrollmentsJson ELSE N'[]' END,
      N'append $', JSON_QUERY(@ProgramJson))
    WHERE LOWER(Email) = LOWER(@CollegeEmail)
      AND NOT EXISTS (
        SELECT 1
        FROM OPENJSON(CASE WHEN ISJSON(ProgramEnrollmentsJson) = 1 THEN ProgramEnrollmentsJson ELSE N'[]' END)
        WITH (programName NVARCHAR(150) N'$.programName') programs
        WHERE programs.programName = @ProgramName
      );
  END;

  IF NOT EXISTS (SELECT 1 FROM dbo.Opportunities WHERE ExternalId = @JobExternalId)
    INSERT INTO dbo.Opportunities
      (ExternalId, OpportunityType, Title, CompanyName, Location, WorkMode, Openings,
       Salary, Description, Eligibility, SkillsJson, ExpiryDate, Status, IsVerified)
    VALUES
      (@JobExternalId, N'Job', N'DEMO - Software Engineering Associate', @CompanyName,
       N'Vijayawada', N'Hybrid', 3, N'Local demo listing',
       N'Sample opportunity for validating the CampusXCompany dashboards. This is not a real vacancy.',
       N'Undergraduate computer science program',
       N'["Software Engineering","JavaScript","SQL"]', DATEADD(DAY, 30, @Today), N'verified', 1);

  IF NOT EXISTS (SELECT 1 FROM dbo.Opportunities WHERE ExternalId = @InternshipExternalId)
    INSERT INTO dbo.Opportunities
      (ExternalId, OpportunityType, Title, CompanyName, Location, WorkMode, Openings,
       Duration, Description, Eligibility, SkillsJson, ExpiryDate, Status, IsVerified)
    VALUES
      (@InternshipExternalId, N'Internship', N'DEMO - Web Development Internship', @CompanyName,
       N'Vijayawada', N'Hybrid', 5, N'8 weeks',
       N'Sample internship listing for local UI verification. This is not a real vacancy.',
       N'Undergraduate computer science program',
       N'["React","TypeScript","Accessibility"]', DATEADD(DAY, 35, @Today), N'verified', 1);

  IF NOT EXISTS (
    SELECT 1 FROM dbo.StudentPassports
    WHERE LOWER(CollegeEmail) = LOWER(@CollegeEmail) AND ProgramName = @ProgramName
  )
    INSERT INTO dbo.StudentPassports
      (CollegeEmail, CollegeName, StudentName, ProgramName, GraduationYear, Bio,
       TechnicalSkillsJson, SoftSkillsJson, ProjectsJson, IsPublic, PublicCode)
    VALUES
      (@CollegeEmail, @CollegeName, N'Student profile', @ProgramName,
       YEAR(@Today) + 1, NULL, N'["Software Engineering","JavaScript","SQL"]',
       N'["Communication","Teamwork"]', N'[]', 1,
       N'de000000-0000-4000-8000-000000000001');

  SELECT TOP (1) @PassportId = StudentPassportId
  FROM dbo.StudentPassports
  WHERE LOWER(CollegeEmail) = LOWER(@CollegeEmail) AND ProgramName = @ProgramName
  ORDER BY StudentPassportId DESC;

  IF NOT EXISTS (
    SELECT 1 FROM dbo.StudentCertificates
    WHERE StudentPassportId = @PassportId AND Title = N'DEMO - Web Development Foundations'
  )
    INSERT INTO dbo.StudentCertificates
      (StudentPassportId, Title, Issuer, IssueDate, CredentialId, FileName,
       ContentType, FileSizeBytes, DocumentDataUrl, VerificationCode)
    VALUES
      (@PassportId, N'DEMO - Web Development Foundations', N'CampusXCompany Sample Issuer',
       DATEADD(DAY, -14, @Today), N'DEMO-CREDENTIAL-001', N'demo-certificate.pdf',
       N'application/pdf', 20, N'data:application/pdf;base64,JVBERi0xLjQKJUVPRgo=',
       N'de000000-0000-4000-8000-000000000002');

  IF NOT EXISTS (
    SELECT 1 FROM dbo.StudentAssessmentAttempts
    WHERE StudentPassportId = @PassportId AND AssessmentType = N'technical'
  )
    INSERT INTO dbo.StudentAssessmentAttempts
      (StudentPassportId, AssessmentType, Score, TotalQuestions, AnswersJson, MissedSkillsJson)
    VALUES (@PassportId, N'technical', 8, 10, N'[]', N'["SQL optimization","Testing"]');

  SELECT TOP (1) @JobOpportunityId = OpportunityId
  FROM dbo.Opportunities WHERE ExternalId = @JobExternalId;

  IF NOT EXISTS (
    SELECT 1 FROM dbo.OpportunityApplications
    WHERE StudentPassportId = @PassportId AND OpportunityExternalId = @JobExternalId
  )
    INSERT INTO dbo.OpportunityApplications
      (OpportunityExternalId, StudentPassportId, CollegeEmail, CollegeName,
       CompanyEmail, CompanyName, Status)
    VALUES (@JobExternalId, @PassportId, @CollegeEmail, @CollegeName,
      @CompanyEmail, @CompanyName, N'reviewing');

  IF NOT EXISTS (
    SELECT 1 FROM dbo.StudentInternships
    WHERE StudentPassportId = @PassportId AND InternshipTitle = N'DEMO - Web Application Internship'
  )
    INSERT INTO dbo.StudentInternships
      (StudentPassportId, CompanyEmail, CompanyName, InternshipTitle, MentorName,
       StartDate, EndDate, Goals, Status, ProgressPercent)
    VALUES (@PassportId, @CompanyEmail, @CompanyName, N'DEMO - Web Application Internship',
      N'Demo Industry Mentor', DATEADD(DAY, -10, @Today), DATEADD(DAY, 45, @Today),
      N'Demo record: practice accessible interface development and code review.', N'in_progress', 65);

  SELECT TOP (1) @InternshipId = StudentInternshipId
  FROM dbo.StudentInternships
  WHERE StudentPassportId = @PassportId AND InternshipTitle = N'DEMO - Web Application Internship'
  ORDER BY StudentInternshipId DESC;

  IF NOT EXISTS (SELECT 1 FROM dbo.StudentInternshipReports WHERE StudentInternshipId = @InternshipId)
    INSERT INTO dbo.StudentInternshipReports
      (StudentInternshipId, AuthorEmail, AuthorType, ProgressPercent, Summary, MentorFeedback)
    VALUES (@InternshipId, @CompanyEmail, N'company', 65,
      N'DEMO: completed the first interface iteration and reviewed accessibility basics.',
      N'DEMO: continue with keyboard navigation and component testing.');

  IF NOT EXISTS (SELECT 1 FROM dbo.CompanyMentors WHERE CompanyEmail = @CompanyEmail AND MentorName = N'Demo Industry Mentor')
    INSERT INTO dbo.CompanyMentors
      (CompanyEmail, CompanyName, MentorName, JobTitle, ExpertiseJson, Bio, IsActive)
    VALUES (@CompanyEmail, @CompanyName, N'Demo Industry Mentor', N'Software Engineering Mentor',
      N'["Career planning","Frontend engineering","Interview practice"]',
      N'Demo mentor profile used for local component testing.', 1);

  SELECT TOP (1) @MentorId = CompanyMentorId FROM dbo.CompanyMentors
  WHERE CompanyEmail = @CompanyEmail AND MentorName = N'Demo Industry Mentor';

  IF NOT EXISTS (
    SELECT 1 FROM dbo.MentorshipRequests
    WHERE CompanyMentorId = @MentorId AND StudentPassportId = @PassportId
  )
    INSERT INTO dbo.MentorshipRequests
      (CompanyMentorId, StudentPassportId, CollegeEmail, CollegeName, RequestMessage, RequestStatus)
    VALUES (@MentorId, @PassportId, @CollegeEmail, @CollegeName,
      N'DEMO: request guidance on interview preparation and career planning.', N'accepted');

  SELECT TOP (1) @MentorshipRequestId = MentorshipRequestId FROM dbo.MentorshipRequests
  WHERE CompanyMentorId = @MentorId AND StudentPassportId = @PassportId
  ORDER BY MentorshipRequestId DESC;

  IF NOT EXISTS (SELECT 1 FROM dbo.MentorshipSessions WHERE MentorshipRequestId = @MentorshipRequestId AND Title = N'DEMO - Career planning session')
    INSERT INTO dbo.MentorshipSessions
      (MentorshipRequestId, Title, StartsAt, DurationMinutes, Location, ScheduledByEmail,
       ScheduledByType, CollegeFeedback, CompanyFeedback)
    VALUES (@MentorshipRequestId, N'DEMO - Career planning session',
      DATEADD(DAY, 2, SYSUTCDATETIME()), 45, N'Online demo session', @CollegeEmail,
      N'college', NULL, NULL);

  IF NOT EXISTS (SELECT 1 FROM dbo.DriveRequests WHERE ExternalId = @DriveExternalId)
    INSERT INTO dbo.DriveRequests
      (ExternalId, CompanyName, CollegeName, DriveDate, ExpectedStudents, Message, AdminStatus, RequestStatus)
    VALUES (@DriveExternalId, @CompanyName, @CollegeName, DATEADD(DAY, 14, @Today), 40,
      N'DEMO: sample approved drive for testing the collaboration and recruitment panels.',
      N'approved', N'accepted');

  SELECT TOP (1) @DriveRequestId = DriveRequestId FROM dbo.DriveRequests
  WHERE ExternalId = @DriveExternalId;

  IF NOT EXISTS (SELECT 1 FROM dbo.DriveMessages WHERE DriveRequestId = @DriveRequestId)
    INSERT INTO dbo.DriveMessages (DriveRequestId, AuthorEmail, AuthorType, AuthorName, MessageText)
    VALUES (@DriveRequestId, @CompanyEmail, N'company', @CompanyName,
      N'DEMO: please confirm campus room and interview schedule.');

  IF NOT EXISTS (SELECT 1 FROM dbo.DriveMeetings WHERE DriveRequestId = @DriveRequestId)
    INSERT INTO dbo.DriveMeetings
      (DriveRequestId, Title, StartsAt, DurationMinutes, Location, ScheduledByEmail, ScheduledByType)
    VALUES (@DriveRequestId, N'DEMO - Drive planning call', DATEADD(DAY, 3, SYSUTCDATETIME()),
      30, N'Online demo meeting', @CompanyEmail, N'company');

  IF NOT EXISTS (SELECT 1 FROM dbo.DriveRecruitmentRounds WHERE DriveRequestId = @DriveRequestId AND RoundNumber = 1)
    INSERT INTO dbo.DriveRecruitmentRounds
      (DriveRequestId, RoundNumber, RoundName, RoundDate, Status, CandidatesCount, SelectedCount, Notes, UpdatedByEmail)
    VALUES (@DriveRequestId, 1, N'DEMO - Technical screen', DATEADD(DAY, 14, @Today),
      N'completed', 40, 8, N'Demo round for analytics and tracker validation.', @CompanyEmail);

  IF NOT EXISTS (
    SELECT 1 FROM dbo.FacultyIndustryCollaborations
    WHERE OrganizerEmail = @CollegeEmail AND Title = N'DEMO - Applied software engineering workshop'
  )
    INSERT INTO dbo.FacultyIndustryCollaborations
      (CollaborationType, Title, Description, OrganizerType, OrganizerEmail, OrganizationName,
       ContactName, PreferredDate, Duration, Status)
    VALUES (N'Industry Training', N'DEMO - Applied software engineering workshop',
      N'Demo collaboration for validating faculty partnership and response workflows.', N'college',
      @CollegeEmail, @CollegeName, N'Demo Placement Office', DATEADD(DAY, 21, @Today),
      N'One-day sample workshop', N'in_progress');

  SELECT TOP (1) @CollaborationId = FacultyIndustryCollaborationId
  FROM dbo.FacultyIndustryCollaborations
  WHERE OrganizerEmail = @CollegeEmail AND Title = N'DEMO - Applied software engineering workshop'
  ORDER BY FacultyIndustryCollaborationId DESC;

  IF NOT EXISTS (
    SELECT 1 FROM dbo.FacultyIndustryCollaborationResponses
    WHERE FacultyIndustryCollaborationId = @CollaborationId AND ResponderEmail = @CompanyEmail
  )
    INSERT INTO dbo.FacultyIndustryCollaborationResponses
      (FacultyIndustryCollaborationId, ResponderType, ResponderEmail, ResponderOrganizationName, Message, Status)
    VALUES (@CollaborationId, N'company', @CompanyEmail, @CompanyName,
      N'DEMO: we can provide a facilitator and sample workshop material.', N'accepted');

  IF NOT EXISTS (SELECT 1 FROM dbo.CompanyIndustryProjects WHERE CompanyEmail = @CompanyEmail AND Title = N'DEMO - Campus service dashboard')
    INSERT INTO dbo.CompanyIndustryProjects
      (CompanyEmail, CompanyName, Title, Description, ProjectCategory, RequiredSkills, Duration, TargetDate, Status)
    VALUES (@CompanyEmail, @CompanyName, N'DEMO - Campus service dashboard',
      N'Demo project for validating project interest, progress, and completion panels.',
      N'Software & Product', N'React, SQL, accessibility', N'6-week sample project',
      DATEADD(DAY, 45, @Today), N'in_progress');

  SELECT TOP (1) @ProjectId = IndustryProjectId FROM dbo.CompanyIndustryProjects
  WHERE CompanyEmail = @CompanyEmail AND Title = N'DEMO - Campus service dashboard'
  ORDER BY IndustryProjectId DESC;

  IF NOT EXISTS (SELECT 1 FROM dbo.IndustryProjectInterests WHERE IndustryProjectId = @ProjectId AND CollegeEmail = @CollegeEmail)
    INSERT INTO dbo.IndustryProjectInterests
      (IndustryProjectId, CollegeEmail, CollegeName, ContactName, StudentCount, Message, Status)
    VALUES (@ProjectId, @CollegeEmail, @CollegeName, N'Demo Placement Office', 6,
      N'DEMO: sample campus team interest for workflow testing.', N'accepted');

  IF NOT EXISTS (SELECT 1 FROM dbo.IndustryProjectProgressUpdates WHERE IndustryProjectId = @ProjectId)
    INSERT INTO dbo.IndustryProjectProgressUpdates
      (IndustryProjectId, AuthorEmail, AuthorType, OrganizationName, ProgressNote)
    VALUES (@ProjectId, @CollegeEmail, N'college', @CollegeName,
      N'DEMO: project scope reviewed and a sample student team assigned.');

  IF NOT EXISTS (SELECT 1 FROM dbo.IndustryEvents WHERE OrganizerEmail = @CompanyEmail AND Title = N'DEMO - Campus technology hackathon')
    INSERT INTO dbo.IndustryEvents
      (OrganizerEmail, OrganizerName, EventType, Title, Description, StartsAt, EndsAt,
       RegistrationDeadline, Location, EventStatus)
    VALUES (@CompanyEmail, @CompanyName, N'hackathon', N'DEMO - Campus technology hackathon',
      N'Sample event for validating registration, attendance, and submission components.',
      DATEADD(DAY, 10, SYSUTCDATETIME()), DATEADD(DAY, 10, DATEADD(HOUR, 6, SYSUTCDATETIME())),
      DATEADD(DAY, 7, @Today), N'Online demo event', N'published');

  SELECT TOP (1) @EventId = IndustryEventId FROM dbo.IndustryEvents
  WHERE OrganizerEmail = @CompanyEmail AND Title = N'DEMO - Campus technology hackathon'
  ORDER BY IndustryEventId DESC;

  IF NOT EXISTS (SELECT 1 FROM dbo.EventRegistrations WHERE IndustryEventId = @EventId AND CollegeEmail = @CollegeEmail)
    INSERT INTO dbo.EventRegistrations (IndustryEventId, CollegeEmail, CollegeName, StudentCount)
    VALUES (@EventId, @CollegeEmail, @CollegeName, 6);

  IF NOT EXISTS (SELECT 1 FROM dbo.EventSubmissions WHERE IndustryEventId = @EventId AND CollegeEmail = @CollegeEmail AND TeamName = N'Demo Campus Team')
    INSERT INTO dbo.EventSubmissions
      (IndustryEventId, CollegeEmail, CollegeName, TeamName, ProjectTitle, Description, SubmissionStatus)
    VALUES (@EventId, @CollegeEmail, @CollegeName, N'Demo Campus Team', N'DEMO - Campus resource finder',
      N'Sample hackathon submission with no student-identifying details.', N'shortlisted');

  IF NOT EXISTS (SELECT 1 FROM dbo.DigitalMous WHERE CollegeEmail = @CollegeEmail AND CompanyEmail = @CompanyEmail AND Title = N'DEMO - Campus hiring partnership')
    INSERT INTO dbo.DigitalMous
      (CollegeEmail, CollegeName, CompanyEmail, CompanyName, Title, Description, StartDate, EndDate,
       Status, FileName, ContentType, FileSizeBytes, DocumentDataUrl)
    VALUES (@CollegeEmail, @CollegeName, @CompanyEmail, @CompanyName, N'DEMO - Campus hiring partnership',
      N'Demo agreement record only. It is not a real or signed agreement.', @Today, DATEADD(DAY, 180, @Today),
      N'pending', N'demo-mou.pdf', N'application/pdf', 20,
      N'data:application/pdf;base64,JVBERi0xLjQKJUVPRgo=');

  IF NOT EXISTS (SELECT 1 FROM dbo.UserNotifications WHERE RecipientEmail = @CollegeEmail AND Title = N'DEMO - Sample placement update')
    INSERT INTO dbo.UserNotifications (RecipientEmail, Title, Message, TargetPath)
    VALUES (@CollegeEmail, N'DEMO - Sample placement update',
      N'Demo notification for validating the college notification center.', N'/college#student-passports');

  IF NOT EXISTS (SELECT 1 FROM dbo.UserNotifications WHERE RecipientEmail = @CompanyEmail AND Title = N'DEMO - Sample campus update')
    INSERT INTO dbo.UserNotifications (RecipientEmail, Title, Message, TargetPath)
    VALUES (@CompanyEmail, N'DEMO - Sample campus update',
      N'Demo notification for validating the company notification center.', N'/company#industry-events');

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
