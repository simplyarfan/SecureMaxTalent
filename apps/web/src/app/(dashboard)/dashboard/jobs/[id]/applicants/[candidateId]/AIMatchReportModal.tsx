"use client";

import { useState } from "react";
import {
  X,
  ChevronDown,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
} from "lucide-react";
import type { AIMatchScore, Candidate } from "./types";
import {
  formatFullDate,
  getMatchColor,
  getLabelDotColor,
  getLabelTextColor,
} from "./types";

function ConfidenceBar({ level }: { level: string }) {
  const bars = level === "High" ? 5 : level === "Medium" ? 3 : 2;
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className={`w-3 h-2 rounded-sm ${i <= bars ? "bg-green-500" : "bg-gray-200"}`}
        />
      ))}
    </div>
  );
}

export default function AIMatchReportModal({
  aiMatchScore,
  candidate,
  onClose,
  onRerun,
  isRerunning,
}: {
  aiMatchScore: AIMatchScore;
  candidate: Candidate;
  onClose: () => void;
  onRerun?: () => void;
  isRerunning?: boolean;
}) {
  const [isTechnicalExpanded, setIsTechnicalExpanded] = useState(false);
  const [isTransferableExpanded, setIsTransferableExpanded] = useState(false);

  // Detect legacy 1-5 scores
  const isLegacy = aiMatchScore.overallScore >= 1 && aiMatchScore.overallScore <= 5;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-[680px] bg-white h-full overflow-y-auto shadow-xl">
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <span className="text-green-600">+</span>
            <h2 className="font-semibold text-gray-900">Applicant Match report (AI)</h2>
          </div>
          <div className="flex items-center gap-3">
            {onRerun && (
              <button
                onClick={onRerun}
                disabled={isRerunning}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isRerunning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-4 w-4" />
                    Rerun Analysis
                  </>
                )}
              </button>
            )}
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Summary Section */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-gray-900">Summary</h3>
              <div className="flex items-center gap-2">
                {isLegacy && (
                  <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded">(legacy score)</span>
                )}
                <span className="text-sm text-gray-500">
                  Updated at: {aiMatchScore.updatedAt ? formatFullDate(aiMatchScore.updatedAt) : "Recently"}
                </span>
              </div>
            </div>

            {/* Summary Score Row */}
            <div className="flex items-center gap-4 mb-4 flex-wrap">
              <div className="flex items-center gap-3">
                <span className={`px-3 py-2 rounded-lg text-white text-lg font-bold ${getMatchColor(aiMatchScore.overallLabel)}`}>
                  {aiMatchScore.overallScore}
                </span>
                <div>
                  <span className="font-semibold text-gray-900">{aiMatchScore.overallLabel}</span>
                  <span className="text-xs text-gray-400 block">out of 100</span>
                </div>
                {aiMatchScore.percentile != null && (
                  <span className="ml-2 px-2 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded-full">
                    Top {100 - aiMatchScore.percentile}% of applicants
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${getLabelDotColor(aiMatchScore.skillsLabel)}`}></span>
                  <span className="text-gray-600">Skills: <span className="font-medium text-gray-900">{aiMatchScore.skillsLabel}</span></span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${getLabelDotColor(aiMatchScore.experienceLabel)}`}></span>
                  <span className="text-gray-600">Experience: <span className="font-medium text-gray-900">{aiMatchScore.experienceLabel}</span></span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${getLabelDotColor(aiMatchScore.educationLabel)}`}></span>
                  <span className="text-gray-600">Education: <span className="font-medium text-gray-900">{aiMatchScore.educationLabel}</span></span>
                </span>
                {aiMatchScore.projectsLabel && (
                  <span className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${getLabelDotColor(aiMatchScore.projectsLabel)}`}></span>
                    <span className="text-gray-600">Projects: <span className="font-medium text-gray-900">{aiMatchScore.projectsLabel}</span></span>
                  </span>
                )}
              </div>
            </div>

            <p className="text-gray-600 text-sm leading-relaxed">{aiMatchScore.narrative}</p>

            {/* Scoring Formula Breakdown */}
            {aiMatchScore.scoringBreakdown && (
              <div className="mt-4 bg-gray-50 rounded-lg p-4">
                <h4 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Scoring Breakdown</h4>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { label: "Skills", weight: 35, score: aiMatchScore.scoringBreakdown.components.skills.final },
                    { label: "Experience", weight: 25, score: aiMatchScore.scoringBreakdown.components.experience.final },
                    { label: "Education", weight: 15, score: aiMatchScore.scoringBreakdown.components.education.final },
                    { label: "Projects", weight: 15, score: aiMatchScore.scoringBreakdown.components.projects.final },
                    { label: "Certs", weight: 10, score: aiMatchScore.scoringBreakdown.components.certs.final },
                  ].map((item) => (
                    <div key={item.label} className="text-center">
                      <div className="text-lg font-bold text-gray-900">{item.score}</div>
                      <div className="text-xs text-gray-500">{item.label} ({item.weight}%)</div>
                      <div className="mt-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-green-500 transition-all"
                          style={{ width: `${item.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Skills Breakdown */}
          <div className="border rounded-lg p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-lg ${getLabelTextColor(aiMatchScore.skillsLabel)}`}>•</span>
              <span className="font-semibold text-gray-900">Skills: {aiMatchScore.skillsLabel}</span>
            </div>
            <p className="text-sm text-gray-500 mb-5">
              Evaluation of skills prioritised by the Job Description
            </p>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-green-50 border border-green-100 rounded-lg p-4">
                <div className="text-2xl font-bold text-gray-900">
                  {aiMatchScore.technicalSkillsCount} of {aiMatchScore.technicalSkillsTotal}
                </div>
                <div className="text-sm font-medium text-gray-700 mt-1">Technical Skills</div>
                <div className="text-xs text-gray-500 mt-1">
                  {aiMatchScore.skillsLabel} matches in top {aiMatchScore.technicalSkillsTotal} ranked technical skills
                </div>
              </div>
              <div className="bg-gray-50 border border-gray-100 rounded-lg p-4">
                <div className="text-2xl font-bold text-gray-900">
                  {aiMatchScore.transferableCount} of {aiMatchScore.transferableTotal}
                </div>
                <div className="text-sm font-medium text-gray-700 mt-1">Transferable Skills</div>
                <div className="text-xs text-gray-500 mt-1">
                  High or better matches for {aiMatchScore.transferableTotal} top ranked personal characteristics
                </div>
              </div>
            </div>

            {/* Technical Skills Table - Collapsible */}
            <div className="mb-6 border-t pt-4">
              <button
                onClick={() => setIsTechnicalExpanded(!isTechnicalExpanded)}
                className="flex items-center gap-2 mb-3 w-full text-left hover:bg-gray-50 -mx-2 px-2 py-1 rounded transition-colors"
              >
                <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${isTechnicalExpanded ? "" : "-rotate-90"}`} />
                <span className="font-medium text-gray-900">Technical Skills</span>
              </button>
              {isTechnicalExpanded && (
                <>
                  <p className="text-xs text-gray-500 mb-3 ml-6">
                    AI evaluation of skills prioritised by the Job Description
                  </p>
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 border-b">
                        <th className="pb-2 font-medium w-16">Rank</th>
                        <th className="pb-2 font-medium">Skill</th>
                        <th className="pb-2 font-medium w-28">Verified by</th>
                        <th className="pb-2 font-medium w-32">Match confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aiMatchScore.technicalSkills && aiMatchScore.technicalSkills.length > 0 ? (
                        aiMatchScore.technicalSkills.map((skill, idx) => (
                          <tr key={idx} className="border-b last:border-0">
                            <td className="py-3 text-sm text-gray-500">#{idx + 1}</td>
                            <td className="py-3 text-sm text-gray-900">{skill.skill}</td>
                            <td className="py-3">
                              {skill.candidateHas ? (
                                <span className={`text-xs font-medium ${
                                  skill.verifiedBy === "Exact match" ? "text-green-700" :
                                  skill.verifiedBy === "Synonym match" || skill.verifiedBy === "Contains match" ? "text-green-600" :
                                  skill.verifiedBy === "+ Inferred" ? "text-blue-600" :
                                  skill.verifiedBy === "Listed in CV" ? "text-green-600" :
                                  "text-green-600"
                                }`}>{skill.verifiedBy}</span>
                              ) : (
                                <span className="text-gray-400 text-xs">—</span>
                              )}
                            </td>
                            <td className="py-3">
                              <ConfidenceBar level={skill.matchConfidence} />
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-sm text-gray-500">
                            No technical skills analyzed
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            {/* Transferable Skills Table - Collapsible */}
            <div className="border-t pt-4">
              <button
                onClick={() => setIsTransferableExpanded(!isTransferableExpanded)}
                className="flex items-center gap-2 mb-3 w-full text-left hover:bg-gray-50 -mx-2 px-2 py-1 rounded transition-colors"
              >
                <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${isTransferableExpanded ? "" : "-rotate-90"}`} />
                <span className="font-medium text-gray-900">Transferable Skills</span>
              </button>
              {isTransferableExpanded && (
                <>
                  <p className="text-xs text-gray-500 mb-3 ml-6">
                    Soft skills inferred from candidate&apos;s experience
                  </p>
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 border-b">
                        <th className="pb-2 font-medium w-16">Rank</th>
                        <th className="pb-2 font-medium">Skill</th>
                        <th className="pb-2 font-medium w-28">Verified by</th>
                        <th className="pb-2 font-medium w-32">Match confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aiMatchScore.transferableSkills && aiMatchScore.transferableSkills.length > 0 ? (
                        aiMatchScore.transferableSkills.map((skill, idx) => (
                          <tr key={idx} className="border-b last:border-0">
                            <td className="py-3 text-sm text-gray-500">#{idx + 1}</td>
                            <td className="py-3 text-sm text-gray-900">{skill.skill}</td>
                            <td className="py-3">
                              {skill.candidateHas ? (
                                <span className="text-green-600 text-xs font-medium" title={skill.verifiedBy}>
                                  {skill.verifiedBy === "—" ? "+ Inferred" : skill.verifiedBy}
                                </span>
                              ) : (
                                <span className="text-gray-400 text-xs">—</span>
                              )}
                            </td>
                            <td className="py-3">
                              <ConfidenceBar level={skill.matchConfidence} />
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-sm text-gray-500">
                            No transferable skills analyzed
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>

          {/* Work Experience */}
          <div className="flex items-center gap-2 py-2">
            <span className={`text-lg ${getLabelTextColor(aiMatchScore.experienceLabel)}`}>•</span>
            <span className="font-semibold text-gray-900">Work Experience: {aiMatchScore.experienceLabel}</span>
          </div>

          {/* Education */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className={`text-lg ${getLabelTextColor(aiMatchScore.educationLabel)}`}>•</span>
              <span className="font-semibold text-gray-900">Education: {aiMatchScore.educationLabel}</span>
            </div>
            <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4 gap-4">
              <div className="flex items-center gap-3 flex-1">
                <GraduationCap className="h-8 w-8 text-gray-400 flex-shrink-0" />
                <div>
                  <div className="text-xs text-gray-500">Highest level of education</div>
                  <div className="font-medium text-gray-900">{aiMatchScore.educationDetails.candidateHighest || "Not specified"}</div>
                </div>
              </div>
              {aiMatchScore.educationLabel === "Not Required" ? (
                <div className="flex items-center gap-2 flex-shrink-0 bg-gray-100 px-3 py-1.5 rounded-full">
                  <CheckCircle2 className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-500">No education requirement</span>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {aiMatchScore.educationDetails.meetsRequirement ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-green-600" />
                        <span className="text-sm text-gray-600">Meets requirement</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-5 w-5 text-amber-500" />
                        <span className="text-sm text-gray-600">Below requirement</span>
                      </>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-xs text-gray-500">Job requirement</div>
                    <div className="font-medium text-gray-900">
                      {aiMatchScore.educationDetails.jobRequirement || "Not specified"}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
