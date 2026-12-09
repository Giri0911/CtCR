"use client";

import { useState } from "react";
import { api } from "../api/client.js";

function StudentLearningToolsPanel({ passport }) {
  const [isOpen, setIsOpen] = useState(false);
  const [assessmentData, setAssessmentData] = useState(null);
  const [careerInsights, setCareerInsights] = useState(null);
  const [assessmentType, setAssessmentType] = useState("");
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const toggleTools = async () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      const data = await api.getStudentAssessments(passport.id);
      setAssessmentData(data);
      setAssessmentType((current) => current || data.assessmentTypes[0]?.id || "");
      setIsOpen(true);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  };

  const submitAssessment = async (event) => {
    event.preventDefault();
    setError("");
    setFeedback("");
    try {
      const attempt = await api.submitStudentAssessment(passport.id, { assessmentType, answers });
      setAssessmentData((current) => ({
        ...current,
        attempts: [attempt, ...current.attempts]
      }));
      setAnswers({});
      setFeedback(`Assessment saved: ${attempt.score}/${attempt.totalQuestions}.`);
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const loadCareerInsights = async () => {
    setError("");
    setFeedback("");
    setIsLoading(true);
    try {
      setCareerInsights(await api.getStudentCareerInsights(passport.id));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedAssessment = assessmentData?.assessmentTypes.find((item) => item.id === assessmentType);

  return (
    <div className="student-learning-tools">
      <button type="button" onClick={toggleTools} disabled={isLoading}>
        {isLoading ? "Loading..." : isOpen ? "Hide learning tools" : "Assess skills and explore careers"}
      </button>
      {error && <p className="student-talent-error" role="alert">{error}</p>}
      {feedback && <p className="student-talent-feedback" role="status">{feedback}</p>}
      {isOpen && (
        <div className="student-learning-content">
          <section>
            <div className="student-learning-heading">
              <div>
                <h4>Online skill assessment</h4>
                <p>Short quizzes are automatically scored; results are practice signals, not hiring decisions.</p>
              </div>
              <label>
                Assessment
                <select value={assessmentType} onChange={(event) => {
                  setAssessmentType(event.target.value);
                  setAnswers({});
                }}>
                  {assessmentData.assessmentTypes.map((assessment) => (
                    <option key={assessment.id} value={assessment.id}>{assessment.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {selectedAssessment && (
              <form className="student-assessment-form" onSubmit={submitAssessment}>
                {selectedAssessment.questions.map((question, questionIndex) => (
                  <fieldset key={question.id}>
                    <legend>{questionIndex + 1}. {question.prompt}</legend>
                    {question.options.map((option, optionIndex) => (
                      <label key={option}>
                        <input
                          type="radio"
                          name={question.id}
                          value={optionIndex}
                          checked={answers[question.id] === optionIndex}
                          onChange={() => setAnswers((current) => ({
                            ...current,
                            [question.id]: optionIndex
                          }))}
                          required
                        />
                        {option}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button type="submit">Submit assessment</button>
              </form>
            )}
            {assessmentData.attempts.length > 0 && (
              <div className="student-assessment-history">
                <strong>Recent attempts</strong>
                {assessmentData.attempts.slice(0, 3).map((attempt) => (
                  <p key={attempt.id}>
                    {assessmentData.assessmentTypes.find((item) => item.id === attempt.type)?.label || attempt.type}:
                    {" "}{attempt.score}/{attempt.totalQuestions}
                    {attempt.missedSkills.length > 0 && ` · Practice ${attempt.missedSkills.join(", ")}`}
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="student-career-insights">
            <div className="student-learning-heading">
              <div>
                <h4>Skill gaps and career guidance</h4>
                <p>Explainable suggestions compare this passport with active, verified opportunities.</p>
              </div>
              <button type="button" onClick={loadCareerInsights} disabled={isLoading}>
                {isLoading ? "Analyzing..." : careerInsights ? "Refresh insights" : "Analyze profile"}
              </button>
            </div>
            {careerInsights && (
              careerInsights.opportunities.length === 0 ? (
                <p className="student-talent-empty">No active verified opportunities with skill requirements are available to compare yet.</p>
              ) : (
                <div className="student-career-results">
                  {careerInsights.skillGaps.length > 0 && (
                    <div className="student-skill-group">
                      <strong>Skills to develop</strong>
                      <div>{careerInsights.skillGaps.map((skill) => <span key={skill}>{skill}</span>)}</div>
                    </div>
                  )}
                  {careerInsights.opportunities.map((opportunity) => (
                    <article key={opportunity.id}>
                      <div>
                        <strong>{opportunity.title}</strong>
                        <span>{opportunity.company} · {opportunity.matchPercent}% skill match</span>
                      </div>
                      {opportunity.missingSkills.length > 0 && (
                        <small>Gaps: {opportunity.missingSkills.join(", ")}</small>
                      )}
                    </article>
                  ))}
                  {careerInsights.learningResources.length > 0 && (
                    <div className="student-project-list">
                      <strong>Suggested learning resources</strong>
                      {careerInsights.learningResources.map((resource) => (
                        <a key={`${resource.skill}-${resource.url}`} href={resource.url} target="_blank" rel="noopener noreferrer">
                          {resource.skill}: {resource.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default StudentLearningToolsPanel;
