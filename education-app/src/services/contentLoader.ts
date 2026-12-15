import type { LessonExamData, TopicMetadata } from '../types';
import { buildLessonKey } from '../utils/lessonKey';
import { uploadedContentStore } from './uploadedContentStore';

type RawExamQuestion = {
  id?: string | number;
  type?: string;
  question?: string;
  options?: string[];
  correctAnswer?: string | number;
  answer?: string | number;
  acceptableAnswers?: string[];
  explanation?: string;
  points?: number;
};

type RawLessonExamData = {
  examId?: string;
  examType?: string;
  title?: string;
  description?: string;
  instructions?: string;
  passingScore?: number;
  timeLimit?: number;
  estimatedTime?: number;
  totalQuestions?: number;
  totalPoints?: number;
  questions?: RawExamQuestion[];
};

function normalizeQuestionType(questionType: unknown): LessonExamData['questions'][number]['type'] {
  if (questionType === 'fill-in-blank') {
    return 'fill-in';
  }

  if (
    questionType === 'multiple-choice' ||
    questionType === 'true-false' ||
    questionType === 'fill-in' ||
    questionType === 'short-answer'
  ) {
    return questionType;
  }

  throw new Error(`Unsupported question type "${String(questionType)}".`);
}

function normalizeCorrectAnswer(question: RawExamQuestion, questionId: string): string | number {
  if (question.correctAnswer !== undefined) {
    return question.correctAnswer;
  }

  if (question.answer !== undefined) {
    return question.answer;
  }

  if (Array.isArray(question.acceptableAnswers) && question.acceptableAnswers.length > 0) {
    return question.acceptableAnswers.join(' or ');
  }

  throw new Error(`Question "${questionId}" is missing a correct answer.`);
}

function normalizeExamData(
  examData: unknown,
  lessonKey: string,
  examType: LessonExamData['examType'],
): LessonExamData {
  if (!examData || typeof examData !== 'object') {
    throw new Error('Exam data must be a JSON object.');
  }

  const rawExam = examData as RawLessonExamData;
  if (!Array.isArray(rawExam.questions)) {
    throw new Error('Exam data must include a questions array.');
  }

  const questions = rawExam.questions.map((question, index) => {
    if (!question || typeof question !== 'object' || Array.isArray(question)) {
      throw new Error(`Question ${index + 1} is malformed.`);
    }

    const questionId = String(question.id ?? `q${index + 1}`);
    const questionText = typeof question.question === 'string' ? question.question : '';
    if (!questionText) {
      throw new Error(`Question "${questionId}" is missing a question prompt.`);
    }

    const points = typeof question.points === 'number' ? question.points : NaN;
    if (Number.isNaN(points)) {
      throw new Error(`Question "${questionId}" is missing points.`);
    }

    return {
      id: questionId,
      type: normalizeQuestionType(question.type),
      question: questionText,
      options: question.options,
      correctAnswer: normalizeCorrectAnswer(question, questionId),
      explanation: question.explanation,
      points,
    };
  });

  return {
    examId: `${lessonKey}-${examType}`,
    examType,
    title: typeof rawExam.title === 'string' && rawExam.title.trim() ? rawExam.title : `${lessonKey} ${examType} exam`,
    description:
      typeof rawExam.description === 'string'
        ? rawExam.description
        : typeof rawExam.instructions === 'string'
          ? rawExam.instructions
          : '',
    passingScore: typeof rawExam.passingScore === 'number' ? rawExam.passingScore : 0,
    timeLimit:
      typeof rawExam.timeLimit === 'number'
        ? rawExam.timeLimit
        : typeof rawExam.estimatedTime === 'number'
          ? rawExam.estimatedTime
          : undefined,
    questions,
  };
}

/**
 * Content loader service for fetching lesson metadata and content
 * Files are stored in public/content/ directory or uploaded to IndexedDB
 */

export class ContentLoader {
  /**
   * Load metadata for a specific topic
   * Checks uploaded content first, then falls back to public folder
   */
  static async loadMetadata(
    grade: number,
    subject: string,
    quarter: number,
    topicName: string,
  ): Promise<TopicMetadata> {
    const lessonId = buildLessonKey({ grade, subject, quarter, topicName });
    const uploadedFile = await uploadedContentStore.getFile(lessonId, 'metadata.json');

    if (uploadedFile && uploadedFile.type === 'text') {
      return JSON.parse(uploadedFile.content as string);
    }

    const path = `/content/grade-${grade}/${subject}/quarter-${quarter}/${topicName}/metadata.json`;

    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to load metadata: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error loading metadata:', error);
      throw error;
    }
  }

  /**
   * Load markdown content for a specific topic
   * Checks uploaded content first, then falls back to public folder
   */
  static async loadContent(
    grade: number,
    subject: string,
    quarter: number,
    topicName: string,
  ): Promise<string> {
    const lessonId = buildLessonKey({ grade, subject, quarter, topicName });
    const uploadedFile = await uploadedContentStore.getFile(lessonId, 'content.md');

    if (uploadedFile && uploadedFile.type === 'text') {
      return uploadedFile.content as string;
    }

    const path = `/content/grade-${grade}/${subject}/quarter-${quarter}/${topicName}/content.md`;

    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to load content: ${response.statusText}`);
      }
      return await response.text();
    } catch (error) {
      console.error('Error loading content:', error);
      throw error;
    }
  }

  /**
   * Load both metadata and content for a topic
   */
  static async loadLesson(
    grade: number,
    subject: string,
    quarter: number,
    topicName: string,
  ): Promise<{ metadata: TopicMetadata; content: string }> {
    const [metadata, content] = await Promise.all([
      this.loadMetadata(grade, subject, quarter, topicName),
      this.loadContent(grade, subject, quarter, topicName),
    ]);

    return {
      metadata,
      content,
    };
  }

  /**
   * Load practice exam for a specific topic
   * Checks uploaded content first, then falls back to public folder
   */
  static async loadPracticeExam(
    grade: number,
    subject: string,
    quarter: number,
    topicName: string,
  ): Promise<LessonExamData> {
    const lessonId = buildLessonKey({ grade, subject, quarter, topicName });
    const uploadedFile = await uploadedContentStore.getFile(lessonId, 'practice.json');

    if (uploadedFile && uploadedFile.type === 'text') {
      return normalizeExamData(JSON.parse(uploadedFile.content as string), lessonId, 'practice');
    }

    const path = `/content/grade-${grade}/${subject}/quarter-${quarter}/${topicName}/practice.json`;

    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to load practice exam: ${response.statusText}`);
      }
      return normalizeExamData(await response.json(), lessonId, 'practice');
    } catch (error) {
      console.error('Error loading practice exam:', error);
      throw error;
    }
  }

  /**
   * Load assessment exam for a specific topic
   * Checks uploaded content first, then falls back to public folder
   */
  static async loadAssessmentExam(
    grade: number,
    subject: string,
    quarter: number,
    topicName: string,
  ): Promise<LessonExamData> {
    const lessonId = buildLessonKey({ grade, subject, quarter, topicName });
    const uploadedFile = await uploadedContentStore.getFile(lessonId, 'assessment.json');

    if (uploadedFile && uploadedFile.type === 'text') {
      return normalizeExamData(JSON.parse(uploadedFile.content as string), lessonId, 'assessment');
    }

    const path = `/content/grade-${grade}/${subject}/quarter-${quarter}/${topicName}/assessment.json`;

    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to load assessment exam: ${response.statusText}`);
      }
      return normalizeExamData(await response.json(), lessonId, 'assessment');
    } catch (error) {
      console.error('Error loading assessment exam:', error);
      throw error;
    }
  }

  /**
   * Get all available lessons (built-in + uploaded)
   */
  static async getAvailableLessons(): Promise<Array<{
    grade: number;
    subject: string;
    quarter: number;
    topicName: string;
    displayName: string;
  }>> {
    const builtInLessons = [
      {
        grade: 11,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-functions',
        displayName: 'Introduction to Functions',
      },
      {
        grade: 11,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-quadratic-equations',
        displayName: 'Quadratic Equations',
      },
      {
        grade: 11,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-trigonometry-intro',
        displayName: 'Trigonometry Introduction',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-from-right-to-oblique-triangles',
        displayName: 'Trigonometry - Lesson 1: From Right to Oblique Triangles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-sines-aas-asa',
        displayName: 'Trigonometry - Lesson 2: Law of Sines for AAS and ASA',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-sines-ssa',
        displayName: 'Trigonometry - Lesson 3: Law of Sines for SSA',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-ambiguous-case-decisions',
        displayName: 'Trigonometry - Lesson 4: Ambiguous Case Decisions',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-cosines-sas',
        displayName: 'Trigonometry - Lesson 5: Law of Cosines for SAS',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-cosines-sss',
        displayName: 'Trigonometry - Lesson 6: Law of Cosines for SSS',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-choosing-sines-or-cosines',
        displayName: 'Trigonometry - Lesson 7: Choosing Law of Sines or Law of Cosines',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-bearings-and-triangle-diagrams',
        displayName: 'Trigonometry - Lesson 8: Bearings and Triangle Diagrams',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-solving-bearing-problems',
        displayName: 'Trigonometry - Lesson 9: Solving Bearing Problems',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-oblique-triangle-navigation-task',
        displayName: 'Trigonometry - Lesson 10: Oblique Triangle Navigation Task',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-oblique-triangles',
        displayName: 'Geometry - Lesson 1: Oblique Triangles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-sines',
        displayName: 'Geometry - Lesson 2: Law of Sines',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-ambiguous-ssa-case',
        displayName: 'Geometry - Lesson 3: Ambiguous SSA Case',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-cosines-for-sides',
        displayName: 'Geometry - Lesson 4: Law of Cosines for Sides',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-law-of-cosines-for-angles',
        displayName: 'Geometry - Lesson 5: Law of Cosines for Angles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-bearings-and-oblique-triangles',
        displayName: 'Geometry - Lesson 6: Bearings and Oblique Triangles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-coordinate-position',
        displayName: 'Geometry - Lesson 7: Coordinate Position',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-translations-with-coordinates',
        displayName: 'Geometry - Lesson 8: Translations with Coordinates',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-reflections-and-rotations-with-coordinates',
        displayName: 'Geometry - Lesson 9: Reflections and Rotations with Coordinates',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-quarter-navigation-transformation-task',
        displayName: 'Geometry - Lesson 10: Quarter Navigation and Transformation Task',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-1-measures-of-position-overview',
        displayName: 'Statistics - Lesson 1: Measures of Position Overview',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-2-quartiles',
        displayName: 'Statistics - Lesson 2: Quartiles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-3-interquartile-range',
        displayName: 'Statistics - Lesson 3: Interquartile Range',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-4-outliers',
        displayName: 'Statistics - Lesson 4: Outliers',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-5-box-and-whisker-plots',
        displayName: 'Statistics - Lesson 5: Box-and-Whisker Plots',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-6-interpreting-box-plots',
        displayName: 'Statistics - Lesson 6: Interpreting Box Plots',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-7-deciles-and-percentiles',
        displayName: 'Statistics - Lesson 7: Deciles and Percentiles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-8-percentile-rank',
        displayName: 'Statistics - Lesson 8: Percentile Rank',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-9-cumulative-frequency-displays',
        displayName: 'Statistics - Lesson 9: Cumulative Frequency Displays',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-statistics-lesson-10-conclusions-from-position-measures',
        displayName: 'Statistics - Lesson 10: Conclusions from Position Measures',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-1-reading-statistical-reports',
        displayName: 'Statistics - Lesson 1: Reading Statistical Reports',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-2-representative-data',
        displayName: 'Statistics - Lesson 2: Representative Data',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-3-claims-and-displays',
        displayName: 'Statistics - Lesson 3: Claims and Displays',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-4-mutually-exclusive-events',
        displayName: 'Statistics - Lesson 4: Mutually Exclusive Events',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-5-complementary-events',
        displayName: 'Statistics - Lesson 5: Complementary Events',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-6-union-of-events',
        displayName: 'Statistics - Lesson 6: Union of Events',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-7-intersection-of-events',
        displayName: 'Statistics - Lesson 7: Intersection of Events',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-8-conditional-probability',
        displayName: 'Statistics - Lesson 8: Conditional Probability',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-9-independent-and-dependent-events',
        displayName: 'Statistics - Lesson 9: Independent and Dependent Events',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-statistics-lesson-10-statistical-report-and-probability-critique',
        displayName: 'Statistics - Lesson 10: Statistical Report and Probability Critique',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-circle-equation-basics',
        displayName: 'Geometry - Lesson 1: Circle Equation Basics',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-graphing-from-center-radius-form',
        displayName: 'Geometry - Lesson 2: Graphing from Center-Radius Form',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-general-form-of-a-circle',
        displayName: 'Geometry - Lesson 3: General Form of a Circle',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-completing-the-square-circle-equations',
        displayName: 'Geometry - Lesson 4: Completing the Square',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-center-radius-to-general-form',
        displayName: 'Geometry - Lesson 5: Center-Radius to General Form',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-finding-equations-from-center-and-radius',
        displayName: 'Geometry - Lesson 6: Finding Equations from Center and Radius',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-equation-from-diameter-endpoints',
        displayName: 'Geometry - Lesson 7: Equation from Diameter Endpoints',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-equation-from-conditions',
        displayName: 'Geometry - Lesson 8: Equation from Conditions',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometric-figures-on-coordinate-plane',
        displayName: 'Geometry - Lesson 9: Geometric Figures on the Coordinate Plane',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-quarter-circle-graphing-task',
        displayName: 'Geometry - Lesson 10: Quarter Circle Graphing Task',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-circle-angle-vocabulary',
        displayName: 'Geometry - Lesson 1: Circle Angle Vocabulary',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-central-and-inscribed-angles',
        displayName: 'Geometry - Lesson 2: Central and Inscribed Angles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-angles-from-intersecting-chords',
        displayName: 'Geometry - Lesson 3: Angles from Intersecting Chords',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-external-secant-and-tangent-angles',
        displayName: 'Geometry - Lesson 4: External Secant and Tangent Angles',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-chord-length-relationships',
        displayName: 'Geometry - Lesson 5: Chord Length Relationships',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-secant-and-tangent-lengths',
        displayName: 'Geometry - Lesson 6: Secant and Tangent Lengths',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-sectors-of-a-circle',
        displayName: 'Geometry - Lesson 7: Sectors of a Circle',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-segments-of-a-circle',
        displayName: 'Geometry - Lesson 8: Segments of a Circle',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-shaded-region-problems',
        displayName: 'Geometry - Lesson 9: Shaded Region Problems',
      },
      {
        grade: 10,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-quarter-circle-geometry-task',
        displayName: 'Geometry - Lesson 10: Quarter Circle Geometry Task',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-indicators-chemical-reaction',
        displayName: 'Chemistry - Lesson 1: How Do You Know a Reaction Happened?',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-acids-bases-salts-indicators',
        displayName: 'Chemistry - Lesson 2: Acids, Bases, and Salts: Identifying Them with Indicators',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-combination-decomposition-reactions',
        displayName: 'Chemistry - Lesson 3: Combination and Decomposition Reactions',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-single-double-replacement-reactions',
        displayName: 'Chemistry - Lesson 4: Single and Double Replacement Reactions',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-environmental-chemical-reactions',
        displayName: 'Chemistry - Lesson 5: Chemical Reactions in the Environment',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-photosynthesis-respiration-reactions',
        displayName: "Chemistry - Lesson 6: Life's Reactions: Photosynthesis and Respiration",
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-writing-chemical-equations',
        displayName: 'Chemistry - Lesson 7: Writing Chemical Equations: Word Form and Formula Form',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-conservation-of-mass-equations',
        displayName: 'Chemistry - Lesson 8: Conservation of Mass: Why Equations Must Balance',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-balancing-chemical-equations',
        displayName: 'Chemistry - Lesson 9: Balancing Chemical Equations: Practice and Strategies',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-reaction-rates-energy',
        displayName: 'Chemistry - Lesson 10: Reaction Rates and Energy',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-homeostasis-body-balance',
        displayName: 'Biology - Lesson 1: Homeostasis: Keeping the Body in Balance',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-feedback-mechanisms',
        displayName: 'Biology - Lesson 2: Feedback Mechanisms: Positive and Negative',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-natural-selection-evolution',
        displayName: 'Biology - Lesson 3: Natural Selection: The Engine of Evolution',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-evolution-key-concepts',
        displayName: 'Biology - Lesson 4: Key Concepts in Evolution',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-evidence-for-evolution',
        displayName: 'Biology - Lesson 5: Evidence for Evolution',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-biotechnology-introduction',
        displayName: 'Biology - Lesson 6: What Is Biotechnology?',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-traditional-biotechnology-fermentation',
        displayName: 'Biology - Lesson 7: Traditional Biotechnology: Fermentation',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-modern-biotechnology-examples',
        displayName: 'Biology - Lesson 8: Modern Biotechnology',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-biotechnology-benefits-risks-ethics',
        displayName: 'Biology - Lesson 9: The Biotechnology Debate',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-carrying-capacity-population-growth',
        displayName: 'Biology - Lesson 10: Carrying Capacity and Population Growth',
      },
      {
        grade: 11,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-motion-kinematics',
        displayName: 'Motion & Kinematics',
      },
      {
        grade: 11,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-genetics-heredity',
        displayName: 'Genetics & Heredity',
      },
      {
        grade: 11,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-argumentative-essays',
        displayName: 'Argumentative Essays',
      },
      {
        grade: 11,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-literary-analysis',
        displayName: 'Literary Analysis',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-evaluating-algebraic-expressions',
        displayName: 'Evaluating Algebraic Expressions',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-linear-quadratic-equations',
        displayName: 'Linear and Quadratic Equations',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-logarithmic-equations',
        displayName: 'Logarithmic Equations',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-coordinate-geometry',
        displayName: 'Coordinate Geometry',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-functions-and-graphing',
        displayName: 'Functions and Graphing',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-inequalities',
        displayName: 'Inequalities',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-operations-and-integers',
        displayName: 'Operations and Integers',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-percentages-ratios-statistics',
        displayName: 'Percentages, Ratios, and Statistics',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-sequences-and-series',
        displayName: 'Sequences and Series',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-1-ratios-percents',
        displayName: 'College Review Week 1: Ratios, Fractions, and Percents',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-2-percent-change-mixtures',
        displayName: 'College Review Week 2: Percent Change, Discounts, and Mixtures',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-3-algebra-modeling',
        displayName: 'College Review Week 3: Algebra Translation and Modeling',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-4-rates-work-motion',
        displayName: 'College Review Week 4: Rates, Work, and Motion',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-5-geometry-foundations',
        displayName: 'College Review Week 5: Geometry Foundations',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-6-circles-similarity-coordinate',
        displayName: 'College Review Week 6: Circles, Similarity, and Coordinate Geometry',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-7-functions-radicals-logs',
        displayName: 'College Review Week 7: Functions, Radicals, and Logarithms',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-college-review-week-8-mixed-review-simulation',
        displayName: 'College Review Week 8: Mixed Review and Simulation',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-plane-solid-geometry',
        displayName: 'Plane and Solid Geometry',
      },
      {
        grade: 12,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-trigonometric-identities',
        displayName: 'Trigonometric Identities',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-atomic-structure-periodic-table',
        displayName: 'Atomic Structure and the Periodic Table',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-chemical-reactions-stoichiometry',
        displayName: 'Chemical Reactions and Stoichiometry',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-matter-solutions-mixtures',
        displayName: 'Matter, Solutions, and Mixtures',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-cellular-biology',
        displayName: 'Cellular Biology',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-genetics-and-evolution',
        displayName: 'Genetics and Evolution',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-organisms-and-ecosystems',
        displayName: 'Organisms and Ecosystems',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-energy-waves-optics',
        displayName: 'Energy, Waves, and Optics',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-mechanics-forces-motion',
        displayName: 'Mechanics: Forces and Motion',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-geology-rock-cycle',
        displayName: 'Geology and the Rock Cycle',
      },
      {
        grade: 12,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-meteorology-astronomy',
        displayName: 'Meteorology and Astronomy',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-narrative-and-fiction',
        displayName: 'Narrative and Fiction Analysis',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-poetry-and-folklore',
        displayName: 'Poetry and Folklore',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 2,
        topicName: 'topic-historical-biographical-texts',
        displayName: 'Historical and Biographical Texts',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 2,
        topicName: 'topic-scientific-environmental-articles',
        displayName: 'Scientific and Environmental Articles',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 3,
        topicName: 'topic-political-sociological-texts',
        displayName: 'Political and Sociological Texts',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 3,
        topicName: 'topic-textual-evidence-and-inference',
        displayName: 'Textual Evidence and Inference',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 4,
        topicName: 'topic-visual-graphic-literacy',
        displayName: 'Visual and Graphic Literacy',
      },
      {
        grade: 12,
        subject: 'english',
        quarter: 4,
        topicName: 'topic-vocabulary-in-context',
        displayName: 'Vocabulary in Context',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Coordinate Plane Basics',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Distance on the Coordinate Plane',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Midpoint of a Segment',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Pyramid Volume Beyond Rectangular Bases',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Cone Volume',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Sphere Volume',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: Pythagorean Theorem',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: Converse of Pythagorean Theorem',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Triangle Inequality',
      },
      {
        grade: 8,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Quarter Application Task',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Polygon Vocabulary',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Drawing Polygons',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Triangles and Quadrilaterals by Angles',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Regular Polygons',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Convex and Non-Convex Polygons',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Angle Pair Relationships',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Interior and Exterior Angles',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Number of Sides and Angle Sums',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Polygon Challenge Problems',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Quarter Polygon Portfolio',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-1',
        displayName: 'Measurement Systems',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-2',
        displayName: 'Length, Area, and Volume Conversion',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-3',
        displayName: 'Cylinder Anatomy',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-4',
        displayName: 'Deriving Cylinder Volume',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-5',
        displayName: 'Cylinder Volume Practice',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-6',
        displayName: 'Cylinder Word Problems',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-7',
        displayName: 'Pyramid Volume Exploration',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-8',
        displayName: 'Square Pyramid Volume',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-9',
        displayName: 'Rectangular Pyramid Volume',
      },
      {
        grade: 7,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-measurement-volume-lesson-10',
        displayName: 'Volume Design Task',
      },
      {
        grade: 8,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-matter-atoms',
        displayName: 'Matter & Atoms',
      },
      {
        grade: 8,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-persuasive-essays',
        displayName: 'Persuasive Essays',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-newtons-first-law-inertia',
        displayName: 'Physics - Lesson 1: Newton\'s First Law: Inertia',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-newtons-second-law-force-mass-acceleration',
        displayName: 'Physics - Lesson 2: Newton\'s Second Law: Force, Mass, and Acceleration',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-newtons-third-law-action-reaction',
        displayName: 'Physics - Lesson 3: Newton\'s Third Law: Action-Reaction',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-electricity-flow-of-electrons',
        displayName: 'Physics - Lesson 4: Electricity: A Flow of Electrons',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-current-voltage-resistance',
        displayName: 'Physics - Lesson 5: Current, Voltage, and Resistance',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-series-parallel-circuits',
        displayName: 'Physics - Lesson 6: Series and Parallel Circuits',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-electromagnetic-radiation',
        displayName: 'Physics - Lesson 7: Electromagnetic Radiation',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-electromagnetic-spectrum',
        displayName: 'Physics - Lesson 8: The Electromagnetic Spectrum',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-uses-electromagnetic-radiation',
        displayName: 'Physics - Lesson 9: Uses of Electromagnetic Radiation',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-harmful-effects-electromagnetic-radiation',
        displayName: 'Physics - Lesson 10: Harmful Effects of Electromagnetic Radiation',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-dna-double-helix',
        displayName: 'Biology - Lesson 1: The Structure of DNA: The Double Helix',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-dna-genes-chromosomes',
        displayName: 'Biology - Lesson 2: DNA, Genes, and Chromosomes',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-mutations-changes-in-dna',
        displayName: 'Biology - Lesson 3: Mutations: Changes in DNA',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-effects-of-mutations',
        displayName: 'Biology - Lesson 4: Effects of Mutations',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-biodiversity-ecosystem-stability',
        displayName: 'Biology - Lesson 5: Biodiversity and Ecosystem Stability',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-endangered-philippine-species',
        displayName: 'Biology - Lesson 6: Endangered Species of the Philippines',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-protecting-conserving-species',
        displayName: 'Biology - Lesson 7: Protecting and Conserving Species',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-philippine-ecosystems-features',
        displayName: 'Biology - Lesson 8: Philippine Ecosystems: Biotic and Abiotic Features',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-human-impact-ecosystems',
        displayName: 'Biology - Lesson 9: Human Impact on Ecosystems',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-survey-reducing-human-impact',
        displayName: 'Biology - Lesson 10: Taking Action: Surveying to Reduce Human Impact',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-evidence-chemical-change',
        displayName: 'Chemistry - Lesson 1: Evidence of a Chemical Change',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-bonds-chemical-change',
        displayName: 'Chemistry - Lesson 2: Bonds and Chemical Change',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-valence-electrons',
        displayName: 'Chemistry - Lesson 3: Valence Electrons Revisited',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-ions-losing-gaining-electrons',
        displayName: 'Chemistry - Lesson 4: Ions: Losing and Gaining Electrons',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-ionic-bonding-sodium-chloride',
        displayName: 'Chemistry - Lesson 5: Ionic Bonding: The Story of Sodium Chloride',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-ionic-compound-formulas-names',
        displayName: 'Chemistry - Lesson 6: Writing Formulas and Names of Ionic Compounds',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-covalent-bonding-sharing-electrons',
        displayName: 'Chemistry - Lesson 7: Covalent Bonding: Sharing Electrons',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-covalent-compound-formulas-names',
        displayName: 'Chemistry - Lesson 8: Writing Formulas and Names of Covalent Compounds',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-metallic-bonding-structures',
        displayName: 'Chemistry - Lesson 9: Metallic Bonding and Structures',
      },
      {
        grade: 9,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-comparing-bonding-properties',
        displayName: 'Chemistry - Lesson 10: Comparing the Properties of Ionic, Covalent, and Metallic Substances',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-projectile-motion',
        displayName: 'Physics - Lesson 1: Projectile Motion',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-elastic-inelastic-collisions',
        displayName: 'Physics - Lesson 2: Collisions: Elastic and Inelastic',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-momentum',
        displayName: 'Physics - Lesson 3: Momentum',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-changing-momentum-force-time',
        displayName: 'Physics - Lesson 4: Changing Momentum: Force and Time',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-reducing-collision-impact',
        displayName: 'Physics - Lesson 5: Reducing the Impact of Collisions',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-conservation-of-momentum',
        displayName: 'Physics - Lesson 6: Conservation of Momentum',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-generating-distributing-electricity',
        displayName: 'Physics - Lesson 7: Generating and Distributing Electricity',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-electrical-safety-home',
        displayName: 'Physics - Lesson 8: Electrical Safety at Home',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-motors-generators',
        displayName: 'Physics - Lesson 9: Motors and Generators',
      },
      {
        grade: 10,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-energy-use-sources',
        displayName: 'Physics - Lesson 10: Energy Use and Energy Sources',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Undefined and Defined Terms',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Angle Notation and Measurement',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Constructing Segments and Angles',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Constructing Perpendicular Lines',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Constructing Parallel Lines',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Angle Pairs',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: Transversal Vocabulary',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: Parallel Line Angle Theorems',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Mixed Parallel and Perpendicular Problems',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Quarter Construction Task',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Conditions for Parallel and Perpendicular Lines',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Formal Quadrilateral Classification',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Parallelogram Properties',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Rectangle, Square, and Rhombus Problems',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Trapezoids and Kites',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Reasoning and Proof Foundations',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: Triangle Congruence Postulates',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: CPCTC and Theorem Problems',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Geometric Constructions',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 2,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Two-Column Congruence Proofs',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Similar Figures',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Scale Factor',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Triangle Similarity: AA',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Triangle Similarity: SSS and SAS',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Proportional Parts',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Indirect Measurement',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: 45-45-90 Triangles',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: 30-60-90 Triangles',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Mixed Similarity and Special Triangle Problems',
      },
      {
        grade: 9,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Quarter Scale Model Task',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-melting-and-freezing',
        displayName: 'Science - Lesson 1: Where Did the Ice Go? Melting and Freezing',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-evaporation-and-condensation',
        displayName: 'Science - Lesson 2: The Disappearing Puddle: Evaporation and Condensation',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-physical-and-chemical-changes',
        displayName: 'Science - Lesson 3: Melting or Burning? Physical and Chemical Changes',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-mixtures-solutions-and-suspensions',
        displayName: 'Science - Lesson 4: What’s in the Glass? Solutions and Suspensions',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-air-as-a-mixture',
        displayName: 'Science - Lesson 5: What’s in the Air We Breathe?',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-separating-mixtures-dry-methods',
        displayName: 'Science - Lesson 6: Separating Mixtures: Picking, Winnowing, Sieving, and Magnets',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-separating-mixtures-wet-methods',
        displayName: 'Science - Lesson 7: Separating Mixtures: Settling, Pouring Off, Filtering, and Evaporation',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-designing-a-fair-test',
        displayName: 'Science - Lesson 8: Change One Thing: How to Design a Fair Test',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-replication-and-measurements',
        displayName: 'Science - Lesson 9: Try It Again: Repeating Trials and Recording Results',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-heart-blood-and-blood-vessels',
        displayName: 'Science - Lesson 1: Follow a Drop of Blood: The Heart, Blood, and Blood Vessels',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-flower-pollination-and-seeds',
        displayName: 'Science - Lesson 2: From Flower to Seed: How Pollination Works',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-plant-propagation-methods',
        displayName: 'Science - Lesson 3: Can You Grow a Plant Without a Seed? Cuttings, Budding, Layering, and Grafting',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-vertebrates-and-invertebrates',
        displayName: 'Science - Lesson 4: With or Without a Backbone? Animals Around Us',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-food-chains-and-food-webs',
        displayName: 'Science - Lesson 5: Who Eats Whom? Building a Food Web',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-scavengers-and-decomposers',
        displayName: 'Science - Lesson 6: Nature’s Cleanup Crew: Scavengers and Decomposers',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-competition-and-predation',
        displayName: 'Science - Lesson 7: Compete or Hunt? How Organisms Interact',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 2,
        topicName: 'topic-biotic-and-abiotic-ecosystem-factors',
        displayName: 'Science - Lesson 8: What Keeps a Pond Alive? Living and Nonliving Factors',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-ramps-and-wedges',
        displayName: 'Science - Lesson 1: Push It Up a Ramp, Split It with a Wedge',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-levers-and-fulcrums',
        displayName: 'Science - Lesson 2: Lift More with Less Force: How Levers Work',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-fixed-and-movable-pulleys',
        displayName: 'Science - Lesson 3: Pull Down to Lift Up: How Pulleys Work',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-waves-carry-energy',
        displayName: 'Science - Lesson 4: Watch the Ripple: How Waves Carry Energy',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-amplitude-wavelength-frequency-speed',
        displayName: 'Science - Lesson 5: Measure a Wave: Amplitude, Wavelength, Frequency, and Speed',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-wave-reflection-and-refraction',
        displayName: 'Science - Lesson 6: When Waves Meet a Barrier: Bouncing and Bending',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-transverse-and-longitudinal-waves',
        displayName: 'Science - Lesson 7: Side to Side or Back and Forth? Two Ways Waves Move',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 3,
        topicName: 'topic-doppler-effect-and-pitch',
        displayName: 'Science - Lesson 8: Why Does a Passing Siren Change Pitch? The Doppler Effect',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-how-volcanoes-form',
        displayName: 'Science - Lesson 1: How Do Volcanoes Form?',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-philippine-volcanoes-and-hazard-maps',
        displayName: 'Science - Lesson 2: Volcanoes Close to Home: Mapping Philippine Volcanoes and Their Hazards',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-volcanic-materials',
        displayName: 'Science - Lesson 3: What Comes Out of a Volcano? Lava, Ash, Rocks, and Gases',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-past-eruptions-and-forecasting',
        displayName: 'Science - Lesson 4: What Past Eruptions Tell Us and What We Still Can’t Predict',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-reading-volcano-advisories',
        displayName: 'Science - Lesson 5: Volcano Alert! Reading PHIVOLCS Advisories and Knowing What to Do',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-philippine-wet-and-dry-seasons',
        displayName: 'Science - Lesson 6: Why Does the Philippines Have Wet and Dry Seasons?',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-earth-rotation-day-and-night',
        displayName: 'Science - Lesson 7: Why Do We Have Day and Night? Earth’s Rotation',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-seasonal-night-sky',
        displayName: 'Science - Lesson 8: Why Do We See Different Stars at Different Times of Year?',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-solar-and-lunar-eclipses',
        displayName: 'Science - Lesson 9: When Shadows Line Up: Solar and Lunar Eclipses',
      },
      {
        grade: 6,
        subject: 'science',
        quarter: 4,
        topicName: 'topic-constellations-navigation-and-filipino-sky-knowledge',
        displayName: 'Science - Lesson 10: Reading the Sky: Constellations, Navigation, and Indigenous Filipino Knowledge',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Tessellation Hunt',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Choosing Units',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Cubic Centimeters and Liters',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Volume of Cubes',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Volume of Rectangular Prisms',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Volume Word Problems',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Area Unit Conversion',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: Composite Area',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: Perimeter of Composite Figures',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Circle Parts and Construction',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 3,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Circumference and Pi',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-1',
        displayName: 'Geometry - Lesson 1: Circle Area Exploration',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-2',
        displayName: 'Geometry - Lesson 2: Using A = pi r squared',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-3',
        displayName: 'Geometry - Lesson 3: Diameter to Area',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-4',
        displayName: 'Geometry - Lesson 4: Semicircle Area',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-5',
        displayName: 'Geometry - Lesson 5: Composite Figures with Circles',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-6',
        displayName: 'Geometry - Lesson 6: Shaded Regions',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-7',
        displayName: 'Geometry - Lesson 7: Circumference Review',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-8',
        displayName: 'Geometry - Lesson 8: Circle Design Problems',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-9',
        displayName: 'Geometry - Lesson 9: Composite Problem Solving',
      },
      {
        grade: 6,
        subject: 'math',
        quarter: 4,
        topicName: 'topic-geometry-lesson-10',
        displayName: 'Geometry - Lesson 10: Quarter Performance Task',
      },
      {
        grade: 5,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-fractions-intro',
        displayName: 'Introduction to Fractions',
      },
      {
        grade: 5,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-fractions-decimals',
        displayName: 'Fractions & Decimals',
      },
      {
        grade: 5,
        subject: 'math',
        quarter: 1,
        topicName: 'topic-basic-geometry',
        displayName: 'Basic Geometry',
      },
      {
        grade: 5,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-plants-photosynthesis',
        displayName: 'Plants & Photosynthesis',
      },
      {
        grade: 5,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-properties-classification-materials',
        displayName: 'Properties & Classification of Materials',
      },
      {
        grade: 5,
        subject: 'science',
        quarter: 1,
        topicName: 'topic-energy-forces',
        displayName: 'Energy & Forces',
      },
      {
        grade: 5,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-story-elements',
        displayName: 'Story Elements',
      },
      {
        grade: 5,
        subject: 'english',
        quarter: 1,
        topicName: 'topic-parts-of-speech',
        displayName: 'Parts of Speech',
      },
    ];

    const uploadedLessons = await uploadedContentStore.getAllLessons();
    const uploadedList = uploadedLessons.map((lesson) => ({
      grade: lesson.grade,
      subject: lesson.subject,
      quarter: lesson.quarter,
      topicName: lesson.topicName,
      displayName: lesson.displayName,
    }));

    return [...builtInLessons, ...uploadedList];
  }
}
