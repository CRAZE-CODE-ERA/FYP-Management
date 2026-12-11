import { GoogleGenAI, Type } from '@google/genai';
import { db } from '../config/db.js';
import { AIAnalysisResult } from '../models/types.js';

let aiClient: GoogleGenAI | null = null;

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export interface SimilarityComparisonEntry {
  id: string;
  sourceType: 'PAST_ARCHIVE' | 'LIVE_TEAM_PROPOSAL' | 'OCCUPIED_TOPIC';
  sourceLabel: string;
  title: string;
  description: string;
  problemStatement: string;
  objectives: string;
  methodology: string;
  technologies: string;
}

export async function analyzeProposalSimilarity(proposal: {
  title: string;
  description: string;
  problemStatement: string;
  objectives: string;
  methodology: string;
  technologies: string;
  excludeTeamId?: string;
}): Promise<AIAnalysisResult> {
  const [previousProjects, allProposals, allTeams, allTopics] = await Promise.all([
    db.PreviousProjects.find(),
    db.Proposals.find(),
    db.Teams.find(),
    db.SupervisorTopics.find(),
  ]);

  const teamMap = new Map<string, any>();
  for (const t of allTeams) {
    const tid = String(t._id || t.id || '');
    if (tid) teamMap.set(tid, t);
  }

  const pastEntries: SimilarityComparisonEntry[] = previousProjects.map((p: any, idx: number) => ({
    id: `PAST-${idx + 1}`,
    sourceType: 'PAST_ARCHIVE',
    sourceLabel: `Past FYP (${p.batchName || 'Previous Batch'})`,
    title: p.title || '',
    description: p.description || '',
    problemStatement: p.problemStatement || '',
    objectives: '',
    methodology: p.methodology || '',
    technologies: Array.isArray(p.technologies) ? p.technologies.join(', ') : (p.technologies || ''),
  }));

  const coveredLiveTeamIds = new Set<string>();
  const coveredTopicIds = new Set<string>();
  const liveEntries: SimilarityComparisonEntry[] = [];

  for (const p of allProposals as any[]) {
    const pTeamId = String(p.teamId || '');
    if (proposal.excludeTeamId && pTeamId === String(proposal.excludeTeamId)) {
      continue;
    }
    if (p.status === 'REJECTED' || p.status === 'DRAFT') {
      continue;
    }
    if (pTeamId) coveredLiveTeamIds.add(pTeamId);
    if (p.selectedTopicId) coveredTopicIds.add(String(p.selectedTopicId));

    const team = teamMap.get(pTeamId);
    const teamLabel = team?.teamCode || `Team ${pTeamId.slice(-4) || 'Active'}`;
    liveEntries.push({
      id: `LIVE-${liveEntries.length + 1}`,
      sourceType: 'LIVE_TEAM_PROPOSAL',
      sourceLabel: `Live Team ${teamLabel} (Sem ${p.semesterNumber || team?.semesterNumber || 7})`,
      title: p.title || '',
      description: p.description || '',
      problemStatement: p.problemStatement || '',
      objectives: p.objectives || '',
      methodology: p.methodology || '',
      technologies: p.technologies || '',
    });
  }

  for (const topic of allTopics as any[]) {
    if (topic.status !== 'OCCUPIED') continue;
    const topicId = String(topic._id || topic.id || '');
    const occTeamId = String(topic.occupiedByTeamId || '');
    if (proposal.excludeTeamId && occTeamId && occTeamId === String(proposal.excludeTeamId)) {
      continue;
    }
    if (coveredTopicIds.has(topicId) || (occTeamId && coveredLiveTeamIds.has(occTeamId))) {
      continue;
    }
    const team = occTeamId ? teamMap.get(occTeamId) : null;
    const teamLabel = team?.teamCode || 'Occupied Team';
    liveEntries.push({
      id: `TOPIC-${liveEntries.length + 1}`,
      sourceType: 'OCCUPIED_TOPIC',
      sourceLabel: `Live Occupied Topic (${teamLabel})`,
      title: topic.title || '',
      description: topic.description || '',
      problemStatement: '',
      objectives: '',
      methodology: '',
      technologies: Array.isArray(topic.technologies) ? topic.technologies.join(', ') : (topic.technologies || ''),
    });
  }

  const allComparisonEntries = [...pastEntries, ...liveEntries];
  const ai = getAIClient();

  if (ai) {
    try {
      const prompt = `
You are the Academic FYP Evaluation and Plagiarism/Originality Engine for a Computer Science Department.
Evaluate the following student proposal for similarity and novelty against BOTH:
1) Archived previously completed university FYP projects, AND
2) Live active proposals and occupied project topics currently selected by other student teams.

STUDENT PROPOSAL:
- Title: ${proposal.title}
- Description: ${proposal.description}
- Problem Statement: ${proposal.problemStatement}
- Objectives: ${proposal.objectives}
- Methodology: ${proposal.methodology}
- Technologies: ${proposal.technologies}

ARCHIVE OF PREVIOUSLY COMPLETED PROJECTS:
${JSON.stringify(pastEntries, null, 2)}

LIVE / ACTIVE STUDENT PROPOSALS & OCCUPIED TOPICS:
${JSON.stringify(liveEntries, null, 2)}

TASK:
1. Compare title, core concept, problem, objectives, features, methodology, and tech stack across BOTH past archived projects and live active student projects.
2. Determine overall highest similarity percentage (0-100%).
3. Classify risk level: LOW (<40%), MEDIUM (40-69%), HIGH (>=70%).
4. In similarProjects, list titles of overlapping past OR live projects with their source tag (e.g., "Title [Past FYP]" or "Title [Live Team FYP-2026-001]").
5. Highlight matching areas.
6. Provide an academic reasoning explanation clearly stating whether overlap comes from past projects, live student proposals, or both.
7. Provide 2-4 concrete, actionable improvement suggestions for students to differentiate and increase innovation.
8. Set isLikelyDuplicate to true only if similarityScore >= 75%.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              similarityScore: {
                type: Type.NUMBER,
                description: 'Calculated similarity percentage between 0 and 100',
              },
              riskLevel: {
                type: Type.STRING,
                description: 'LOW, MEDIUM, or HIGH',
              },
              similarProjects: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Titles of past or live projects with noticeable overlap, tagged by source',
              },
              matchingAreas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Specific overlapping areas, e.g., problem domain, methodology, feature set',
              },
              reasoning: {
                type: Type.STRING,
                description: 'Detailed academic evaluation reasoning mentioning past and/or live overlap',
              },
              improvementSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Suggestions to make the project novel and distinct',
              },
              isLikelyDuplicate: {
                type: Type.BOOLEAN,
                description: 'True if project lacks sufficient academic novelty compared to past or live work',
              },
            },
            required: [
              'similarityScore',
              'riskLevel',
              'similarProjects',
              'matchingAreas',
              'reasoning',
              'improvementSuggestions',
              'isLikelyDuplicate',
            ],
          },
        },
      });

      const responseText = response.text?.trim();
      if (responseText) {
        const parsed: AIAnalysisResult = JSON.parse(responseText);
        if (!['LOW', 'MEDIUM', 'HIGH'].includes(parsed.riskLevel)) {
          parsed.riskLevel = parsed.similarityScore >= 70 ? 'HIGH' : parsed.similarityScore >= 40 ? 'MEDIUM' : 'LOW';
        }
        return parsed;
      }
    } catch (err: any) {
      console.warn('Gemini API call failed or timed out, using contextual academic similarity fallback:', err.message);
    }
  }

  // Fallback heuristic comparison against both past and live projects
  return computeFallbackSimilarity(proposal, allComparisonEntries);
}

function computeFallbackSimilarity(
  proposal: {
    title: string;
    description: string;
    problemStatement: string;
    objectives: string;
    methodology: string;
    technologies: string;
  },
  comparisonEntries: SimilarityComparisonEntry[]
): AIAnalysisResult {
  const normalize = (t: string) =>
    (t || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3);

  const proposalWords = new Set([
    ...normalize(proposal.title),
    ...normalize(proposal.description),
    ...normalize(proposal.problemStatement),
    ...normalize(proposal.objectives),
    ...normalize(proposal.methodology),
    ...normalize(proposal.technologies),
  ]);

  let maxScore = 10;
  let mostSimilar: SimilarityComparisonEntry | null = null;
  const scoredMatches: { entry: SimilarityComparisonEntry; score: number }[] = [];

  for (const item of comparisonEntries) {
    const itemWords = new Set([
      ...normalize(item.title),
      ...normalize(item.description),
      ...normalize(item.problemStatement),
      ...normalize(item.objectives),
      ...normalize(item.methodology),
      ...normalize(item.technologies),
    ]);

    let common = 0;
    for (const w of proposalWords) {
      if (itemWords.has(w)) common++;
    }

    const ratio = Math.min(Math.round((common / Math.max(proposalWords.size, 1)) * 100), 98);
    if (ratio >= 40) {
      scoredMatches.push({ entry: item, score: ratio });
    }
    if (ratio > maxScore) {
      maxScore = ratio;
      mostSimilar = item;
    }
  }

  scoredMatches.sort((a, b) => b.score - a.score);
  const matches = scoredMatches.slice(0, 5).map((m) => `${m.entry.title} [${m.entry.sourceLabel}]`);

  const matchingAreas: string[] = [];
  if (mostSimilar && maxScore >= 25) {
    matchingAreas.push('Core domain problem formulation');
    if (maxScore >= 40) matchingAreas.push('Target features and technical scope');
    if (maxScore > 55) matchingAreas.push('Methodological approach and technology stack');
  }

  const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
    maxScore >= 70 ? 'HIGH' : maxScore >= 40 ? 'MEDIUM' : 'LOW';

  const improvementSuggestions: string[] = [];
  if (riskLevel === 'HIGH') {
    improvementSuggestions.push('Incorporate specialized real-time telemetry or a distinct target user workflow to separate this proposal from overlapping work.');
    improvementSuggestions.push('Formulate unique problem objectives and measurable evaluation benchmarks not covered by the matched project.');
    improvementSuggestions.push('Differentiate the architecture or dataset so the project maintains clear academic originality.');
  } else if (riskLevel === 'MEDIUM') {
    improvementSuggestions.push('Add an advanced validation methodology such as comparative benchmarking or stress testing.');
    improvementSuggestions.push('Refine the feature set and domain constraints to increase distinction from existing department topics.');
  } else {
    improvementSuggestions.push('Strong novelty profile across both archived and active student projects. Ensure concrete metrics are defined for evaluation.');
    improvementSuggestions.push('Document anticipated API and module boundaries early in the Semester 7 proposal deliverable.');
  }

  return {
    similarityScore: maxScore,
    riskLevel,
    similarProjects: matches,
    matchingAreas,
    reasoning: mostSimilar && maxScore >= 25
      ? `Proposal exhibits ${maxScore}% topical overlap with ${mostSimilar.sourceType === 'PAST_ARCHIVE' ? 'archived project' : 'active project'} "${mostSimilar.title}" (${mostSimilar.sourceLabel}) across past and live department records. Differentiating core features or methodology will strengthen academic novelty.`
      : 'Original proposal with low overlap against both archived FYPs and active student team projects. Novelty criteria are well met.',
    improvementSuggestions,
    isLikelyDuplicate: maxScore >= 75,
  };
}
