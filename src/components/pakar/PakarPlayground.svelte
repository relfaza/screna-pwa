<script lang="ts">
  import { onMount } from 'svelte';
  import type { KbVersionDetail, KbVersionMeta, PathwayUpdateRequest } from '../../../shared/api';
  import type {
    AnswerTypeCode,
    ContextFactChip,
    EducationGuideDef,
    KnowledgeBase,
    PathwayDefinition,
    PathwayStepDefinition,
    RegressionReport,
    RuleDefinition,
    RuleType,
    SymptomInfo,
    SymptomOptionDef,
    TriageCode,
  } from '../../../shared/types';
  import {
    ANSWER_TYPE_PRESETS,
    MOBILE_DEFAULT_PATHWAYS,
    RISK_ITEM_CATALOG,
  } from '../../../shared/mobileScreeningPreset';
  import {
    ANSWER_TYPE_HUMAN,
    PAIN_LOCATION_HUMAN,
    PAIN_REGION_OPTIONS,
    PATHWAY_HUMAN_META,
    RULE_TYPE_HUMAN,
    buildHumanLookup,
    formatConclusionHuman,
    formatGateSentence,
    formatRuleSentence,
    formatTriageRangeHuman,
    generateNextGuideCode,
    generateNextSymptomCode,
    hydrateEffectiveKb,
    resolveAnswerTypeCode,
  } from '../../../shared/clinicalLabels';
  import { resolveSimulationSteps, simulateScreening } from '../../../shared/hybridSimulator';
  import { api, errorMessage } from '../../lib/api';
  import { formatWibTimestamp } from '../../lib/adminOverview';
  import { session } from '../../lib/session.svelte';
  import ClinicalRuleModal from './ClinicalRuleModal.svelte';

  type CategoryKey = 'RED_FLAG' | 'CHEST_EPIGASTRIC' | 'DIARRHEA' | 'CONSTIPATION' | 'ABDOMINAL_PAIN';
  type PlaygroundTab = 'alur' | 'hasil' | 'logika' | 'edukasi' | 'simulasi';

  const CATEGORY_ORDER: CategoryKey[] = [
    'RED_FLAG',
    'CHEST_EPIGASTRIC',
    'DIARRHEA',
    'CONSTIPATION',
    'ABDOMINAL_PAIN',
  ];

  interface Props {
    onDraftChange?: (hasOpenDraft: boolean) => void;
  }

  let { onDraftChange }: Props = $props();

  let versions = $state<KbVersionMeta[]>([]);
  let rawDetail = $state<KbVersionDetail | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let busy = $state<string | null>(null);
  let lastRegression = $state<RegressionReport | null>(null);

  let activeTab = $state<PlaygroundTab>('alur');
  let activeCategory = $state<CategoryKey>('RED_FLAG');
  let selectedSymCode = $state('');
  let isNewQuestion = $state(false);
  let showPathwaySettings = $state(false);

  // Modal aturan
  let ruleModalState = $state<{ open: boolean; rule: RuleDefinition | null; defaultSym: string | null }>({
    open: false,
    rule: null,
    defaultSym: null,
  });

  // Form pertanyaan
  let qCode = $state('');
  let qLabel = $state('');
  let qQuestion = $state('');
  let qPathwayQuestion = $state('');
  let qExplanation = $state('');
  let qIsRedFlag = $state(false);
  let qFemaleOnly = $state(false);
  let qPainRegion = $state('');
  let qCategories = $state<string[]>([]);
  let qAnswerType = $state<AnswerTypeCode>('YES_NO');
  let qPromptHint = $state('');
  let qOptions = $state<SymptomOptionDef[]>([]);

  // Pengaturan alur & syarat tampil bersyarat
  let qInPathway = $state(true);
  let qIsCrossSafety = $state(false);
  let qGateSymptom = $state('');
  let qGateWhenNegative = $state(false);
  let qGateMinPct = $state(20);
  let qGatePainLocations = $state<string[]>([]);

  // Pengaturan jalur (chip durasi & item risiko)
  let pathwayDurationChips = $state<ContextFactChip[]>([]);
  let pathwayRiskIds = $state<string[]>([]);

  // Tab Hasil & Penanganan
  let selectedTriage = $state<TriageCode>('T1');
  let trName = $state('');
  let trTimeframe = $state('');
  let trRec = $state('');
  let trReminder = $state('');
  let trDontList = $state('');

  let selectedDisease = $state('P01');
  let dName = $state('');
  let dShort = $state('');
  let dOverview = $state('');
  let dRange = $state('');
  let dRelated = $state<string[]>([]);
  let dTypical = $state('');
  let dCauses = $state('');
  let dDo = $state('');
  let dAvoid = $state('');
  let dSeeDoctor = $state('');
  let dEmergency = $state('');
  let dMyths = $state<Array<{ myth: string; fact: string }>>([]);
  let dRefs = $state('');

  // Tab Logika Penentuan
  let logicFilter = $state<'ALL' | RuleType>('ALL');
  let logicQuery = $state('');

  // Tab Panduan Edukasi (Multi-bagian + Mitos vs Fakta + Pengantar)
  interface GuideSectionDraft {
    heading: string;
    summary: string;
    pointsText: string;
  }
  let guideCode = $state('');
  let guideCategory = $state<'PRACTICAL' | 'NUTRITION' | 'SAFETY' | 'DISEASE'>('PRACTICAL');
  let guideBadge = $state('Panduan Praktis');
  let guideTitle = $state('');
  let guideShort = $state('');
  let guideOverview = $state('');
  let guideReadMin = $state(3);
  let guideSections = $state<GuideSectionDraft[]>([
    { heading: 'Langkah Praktis Non-Obat', summary: '', pointsText: '' },
  ]);
  let guideMyths = $state<Array<{ myth: string; fact: string }>>([]);
  let guideRefs = $state('');

  // Tab Simulasi Pasien Langsung
  let simCategory = $state<Exclude<CategoryKey, 'RED_FLAG'>>('CHEST_EPIGASTRIC');
  let simPainLoc = $state<string>('EPIGASTRIC');
  let simRedFlags = $state<string[]>([]);
  let simAnswers = $state<Record<string, number>>({});
  let simDuration = $state(3);
  let simVulnerable = $state(false);
  let simAlarm = $state(false);

  // Derived KB efektif (selalu selaras dengan isi Mobile sejak detik pertama)
  const hydrated = $derived(rawDetail ? hydrateEffectiveKb(rawDetail) : null);
  const effectiveKb = $derived(hydrated?.kb ?? null);
  const needsPresetSync = $derived(hydrated?.needsPresetSync ?? false);

  const publishedVersion = $derived(versions.find((v) => v.status === 'PUBLISHED') ?? null);
  const openDraft = $derived(versions.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ?? null);
  const isEditable = $derived(rawDetail?.meta.status === 'DRAFT');

  const isCurrentUserContributor = $derived.by(() => {
    const uid = session.user?.id;
    if (!uid || !rawDetail) return false;
    return rawDetail.kontributor.some((k) => k.userId === uid);
  });

  const humanLookup = $derived(
    effectiveKb
      ? buildHumanLookup(
          effectiveKb.symptoms,
          effectiveKb.diseases,
          effectiveKb.triageLevels,
          effectiveKb.contextFacts ?? []
        )
      : buildHumanLookup([], [], [], [])
  );

  const symptomByCode = $derived.by(() => {
    const map = new Map<string, SymptomInfo>();
    for (const s of effectiveKb?.symptoms ?? []) map.set(s.code, s);
    return map;
  });

  const activePathway = $derived.by((): PathwayDefinition | null => {
    if (!effectiveKb || activeCategory === 'RED_FLAG') return null;
    return (
      effectiveKb.pathways?.find((p) => p.code === activeCategory) ??
      MOBILE_DEFAULT_PATHWAYS.find((p) => p.code === activeCategory) ??
      null
    );
  });

  const categoryQuestions = $derived.by(() => {
    const all = effectiveKb?.symptoms ?? [];
    if (activeCategory === 'RED_FLAG') {
      return all
        .filter((s) => s.isRedFlag)
        .map((s, idx) => ({
          symptom: s,
          stepIndex: idx + 1,
          inPathway: true,
          step: null as PathwayStepDefinition | null,
        }));
    }
    const steps = activePathway?.steps ?? [];
    const seen = new Set<string>();
    const list: Array<{
      symptom: SymptomInfo;
      stepIndex: number | null;
      inPathway: boolean;
      step: PathwayStepDefinition | null;
    }> = [];
    steps.forEach((st, idx) => {
      const sym = symptomByCode.get(st.symptomCode);
      if (sym && !sym.isRedFlag) {
        seen.add(sym.code);
        list.push({ symptom: sym, stepIndex: idx + 1, inPathway: true, step: st });
      }
    });
    for (const s of all) {
      if (!s.isRedFlag && !seen.has(s.code) && s.complaintCategories.includes(activeCategory)) {
        list.push({ symptom: s, stepIndex: null, inPathway: false, step: null });
      }
    }
    return list;
  });

  const earlierGateOptions = $derived.by(() => {
    if (activeCategory === 'RED_FLAG' || !activePathway) return [];
    const steps = activePathway.steps ?? [];
    const targetIdx = steps.findIndex((st) => st.symptomCode === qCode);
    const slice = targetIdx >= 0 ? steps.slice(0, targetIdx) : steps;
    return slice
      .map((st) => symptomByCode.get(st.symptomCode))
      .filter((s): s is SymptomInfo => Boolean(s && s.code !== qCode));
  });

  const linkedRules = $derived.by(() => {
    if (!effectiveKb || !qCode) return [];
    const target = qCode.toUpperCase();
    return effectiveKb.rules.filter((r) => r.premises.some((p) => p.factCode.toUpperCase() === target));
  });

  const filteredRules = $derived.by(() => {
    if (!effectiveKb) return [];
    const q = logicQuery.trim().toLowerCase();
    return effectiveKb.rules.filter((r) => {
      if (logicFilter !== 'ALL' && r.type !== logicFilter) return false;
      if (!q) return true;
      const sentence = `${formatRuleSentence(r.premises, humanLookup)} ${formatConclusionHuman(r, humanLookup)} ${r.explanation}`.toLowerCase();
      return sentence.includes(q);
    });
  });

  const simStepPlan = $derived(
    effectiveKb
      ? resolveSimulationSteps(
          effectiveKb,
          simCategory,
          simCategory === 'ABDOMINAL_PAIN' ? simPainLoc : null,
          simAnswers
        )
      : { active: [], skipped: [] }
  );

  const simOutput = $derived(
    effectiveKb
      ? simulateScreening(effectiveKb, {
          category: simCategory,
          painLocation: simCategory === 'ABDOMINAL_PAIN' ? simPainLoc : null,
          redFlagYesCodes: simRedFlags,
          symptomCf: simAnswers,
          durationDays: Number(simDuration) || 0,
          isVulnerable: simVulnerable,
          hasAlarmSigns: simAlarm,
        })
      : null
  );

  function countQuestionsInCategory(cat: CategoryKey): number {
    const all = effectiveKb?.symptoms ?? [];
    if (cat === 'RED_FLAG') return all.filter((s) => s.isRedFlag).length;
    const pw = effectiveKb?.pathways?.find((p) => p.code === cat);
    const set = new Set<string>();
    for (const st of pw?.steps ?? []) {
      if (symptomByCode.has(st.symptomCode)) set.add(st.symptomCode);
    }
    for (const s of all) {
      if (!s.isRedFlag && s.complaintCategories.includes(cat)) set.add(s.code);
    }
    return set.size;
  }

  function linesToList(val: string): string[] {
    return val
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }

  function selectSymptom(s: SymptomInfo) {
    isNewQuestion = false;
    selectedSymCode = s.code;
    qCode = s.code;
    qLabel = s.label;
    qQuestion = s.question;
    qPathwayQuestion =
      activeCategory !== 'RED_FLAG' ? (s.questionsByPathway?.[activeCategory] ?? '') : '';
    qExplanation = s.explanation;
    qIsRedFlag = s.isRedFlag;
    qFemaleOnly = Boolean(s.femaleReproductiveOnly);
    qPainRegion = s.painRegion ?? '';
    qCategories = s.isRedFlag ? ['RED_FLAG'] : [...s.complaintCategories];
    qAnswerType = resolveAnswerTypeCode(s);
    qPromptHint = s.promptHint ?? '';
    qOptions = (s.options && s.options.length > 0 ? s.options : ANSWER_TYPE_PRESETS[qAnswerType]).map(
      (o) => ({ ...o })
    );

    const step = activePathway?.steps?.find((st) => st.symptomCode === s.code) ?? null;
    qInPathway = Boolean(step);
    qIsCrossSafety = Boolean(step?.isCrossSafety);
    qGateSymptom = step?.showIf?.symptomCode ?? '';
    qGateWhenNegative = Boolean(step?.showIf?.whenNegative);
    qGateMinPct = Math.round((step?.showIf?.minCf ?? 0.2) * 100);
    qGatePainLocations = [...(step?.showIf?.painLocations ?? [])];
  }

  function hydratePathwayControls(cat: CategoryKey) {
    if (cat === 'RED_FLAG' || !effectiveKb) {
      pathwayDurationChips = [];
      pathwayRiskIds = [];
      return;
    }
    const pw =
      effectiveKb.pathways?.find((p) => p.code === cat) ??
      MOBILE_DEFAULT_PATHWAYS.find((p) => p.code === cat);
    pathwayDurationChips = (pw?.durationChips ?? []).map((c) => ({ ...c }));
    pathwayRiskIds = [...(pw?.riskItemCodes ?? [])];
  }

  function switchCategory(cat: CategoryKey) {
    activeCategory = cat;
    showPathwaySettings = false;
    hydratePathwayControls(cat);
    const first = categoryQuestions[0]?.symptom;
    if (first) selectSymptom(first);
    else startNewQuestion();
  }

  function startNewQuestion() {
    if (!effectiveKb) return;
    isNewQuestion = true;
    const code = generateNextSymptomCode(effectiveKb.symptoms);
    selectedSymCode = code;
    qCode = code;
    qLabel = '';
    qQuestion = '';
    qPathwayQuestion = '';
    qExplanation = '';
    qIsRedFlag = activeCategory === 'RED_FLAG';
    qFemaleOnly = false;
    qPainRegion =
      activeCategory === 'CHEST_EPIGASTRIC'
        ? 'epigastric'
        : activeCategory === 'ABDOMINAL_PAIN'
          ? 'general_abdomen'
          : '';
    qCategories = activeCategory === 'RED_FLAG' ? ['RED_FLAG'] : [activeCategory];
    qAnswerType = qIsRedFlag ? 'YES_NO' : 'INTENSITY_3';
    qPromptHint = '';
    qOptions = ANSWER_TYPE_PRESETS[qAnswerType].map((o) => ({ ...o }));
    qInPathway = activeCategory !== 'RED_FLAG';
    qIsCrossSafety = false;
    qGateSymptom = '';
    qGateWhenNegative = false;
    qGateMinPct = 20;
    qGatePainLocations = [];
  }

  function hydrateTriage(code: TriageCode) {
    const t = effectiveKb?.triageLevels.find((x) => x.code === code);
    if (!t) return;
    selectedTriage = code;
    trName = t.name;
    trTimeframe = t.timeframe;
    trRec = t.recommendation;
    trReminder = t.reminderHours === null ? '' : String(t.reminderHours);
    trDontList = (t.dontList ?? []).join('\n');
  }

  function hydrateDisease(code: string) {
    const d = effectiveKb?.diseases.find((x) => x.code === code);
    if (!d) return;
    selectedDisease = code;
    dName = d.name;
    dShort = d.shortDescription;
    dOverview = d.overview ?? '';
    dRange = formatTriageRangeHuman(d.triageRange);
    dRelated = [...d.relatedSymptoms];
    dTypical = (d.typicalSymptoms ?? []).join('\n');
    dCauses = (d.causesAndTriggers ?? []).join('\n');
    dDo = d.educationDo.join('\n');
    dAvoid = d.educationAvoid.join('\n');
    dSeeDoctor = d.educationSeeDoctor.join('\n');
    dEmergency = (d.emergencySigns ?? []).join('\n');
    dMyths = (d.mythsVsFacts ?? []).map((m) => ({ myth: m.myth, fact: m.fact }));
    dRefs = (d.references ?? []).join('\n');
  }

  function hydrateGuide(g: EducationGuideDef) {
    guideCode = g.code;
    guideCategory = (['PRACTICAL', 'NUTRITION', 'SAFETY', 'DISEASE'].includes(g.category)
      ? g.category
      : 'PRACTICAL') as typeof guideCategory;
    guideBadge = g.badgeLabel;
    guideTitle = g.title;
    guideShort = g.shortDescription;
    guideOverview = g.overview ?? '';
    guideReadMin = g.readMinutes || 3;
    guideSections =
      g.sections && g.sections.length > 0
        ? g.sections.map((s) => ({
            heading: s.heading,
            summary: s.summary ?? '',
            pointsText: (s.points ?? []).join('\n'),
          }))
        : [{ heading: 'Langkah Praktis Non-Obat', summary: '', pointsText: '' }];
    guideMyths = (g.mythsVsFacts ?? []).map((m) => ({ myth: m.myth, fact: m.fact }));
    guideRefs = (g.references ?? []).join('\n');
  }

  function startNewGuide() {
    guideCode = generateNextGuideCode((effectiveKb?.educationGuides ?? []).map((g) => g.code));
    guideCategory = 'PRACTICAL';
    guideBadge = 'Panduan Praktis';
    guideTitle = '';
    guideShort = '';
    guideOverview = '';
    guideReadMin = 3;
    guideSections = [{ heading: 'Langkah Praktis Non-Obat', summary: '', pointsText: '' }];
    guideMyths = [];
    guideRefs = '';
  }

  function addGuideSection() {
    guideSections = [...guideSections, { heading: '', summary: '', pointsText: '' }];
  }

  function removeGuideSection(idx: number) {
    if (guideSections.length <= 1) return;
    guideSections = guideSections.filter((_, i) => i !== idx);
  }

  function addDiseaseMyth() {
    dMyths = [...dMyths, { myth: '', fact: '' }];
  }

  function removeDiseaseMyth(idx: number) {
    dMyths = dMyths.filter((_, i) => i !== idx);
  }

  function addGuideMyth() {
    guideMyths = [...guideMyths, { myth: '', fact: '' }];
  }

  function removeGuideMyth(idx: number) {
    guideMyths = guideMyths.filter((_, i) => i !== idx);
  }

  function resetSimulationFor(cat: Exclude<CategoryKey, 'RED_FLAG'>) {
    simCategory = cat;
    simAnswers = {};
    simRedFlags = [];
    if (cat === 'ABDOMINAL_PAIN') simPainLoc = 'EPIGASTRIC';
  }

  async function loadAll(keepSelection = true) {
    loading = true;
    error = null;
    try {
      const list = await api.get<KbVersionMeta[]>('/api/kb-admin/versions');
      versions = list;
      const target =
        list.find((v) => v.status === 'DRAFT' || v.status === 'VALIDATED') ??
        list.find((v) => v.status === 'PUBLISHED') ??
        list[0];
      onDraftChange?.(list.some((v) => v.status === 'DRAFT' || v.status === 'VALIDATED'));
      if (target) {
        const detail = await api.get<KbVersionDetail>(`/api/kb-admin/versions/${target.versi}`);
        rawDetail = detail;
        // Hydrate tampilan efektif untuk inisialisasi form
        const eff = hydrateEffectiveKb(detail).kb;
        const pw = eff.pathways?.find((p) => p.code === activeCategory);
        pathwayDurationChips = (pw?.durationChips ?? []).map((c) => ({ ...c }));
        pathwayRiskIds = [...(pw?.riskItemCodes ?? [])];

        const cur = keepSelection && selectedSymCode ? eff.symptoms.find((s) => s.code === selectedSymCode) : null;
        if (cur) {
          selectSymptom(cur);
        } else {
          const initialSym =
            activeCategory === 'RED_FLAG'
              ? eff.symptoms.find((s) => s.isRedFlag)
              : eff.symptoms.find((s) => s.code === pw?.steps?.[0]?.symptomCode);
          if (initialSym) selectSymptom(initialSym);
        }

        const t = eff.triageLevels.find((x) => x.code === selectedTriage) ?? eff.triageLevels[0];
        if (t) {
          selectedTriage = t.code;
          trName = t.name;
          trTimeframe = t.timeframe;
          trRec = t.recommendation;
          trReminder = t.reminderHours === null ? '' : String(t.reminderHours);
          trDontList = (t.dontList ?? []).join('\n');
        }
        const d = eff.diseases.find((x) => x.code === selectedDisease) ?? eff.diseases[0];
        if (d) {
          selectedDisease = d.code;
          dName = d.name;
          dShort = d.shortDescription;
          dOverview = d.overview ?? '';
          dRange = formatTriageRangeHuman(d.triageRange);
          dRelated = [...d.relatedSymptoms];
          dTypical = (d.typicalSymptoms ?? []).join('\n');
          dCauses = (d.causesAndTriggers ?? []).join('\n');
          dDo = d.educationDo.join('\n');
          dAvoid = d.educationAvoid.join('\n');
          dSeeDoctor = d.educationSeeDoctor.join('\n');
          dEmergency = (d.emergencySigns ?? []).join('\n');
          dMyths = (d.mythsVsFacts ?? []).map((m) => ({ myth: m.myth, fact: m.fact }));
          dRefs = (d.references ?? []).join('\n');
        }
        const guidesList = eff.educationGuides ?? [];
        if (guidesList.length > 0 && !guideTitle) {
          hydrateGuide(guidesList[0]);
        } else if (!guideCode) {
          startNewGuide();
        }
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadAll(false);
  });

  async function handleStartEditMode() {
    if (busy) return;
    busy = 'start-draft';
    error = null;
    notice = null;
    try {
      const created = await api.post<KbVersionMeta>('/api/kb-admin/versions', {
        catatan: 'Pembaruan alur pertanyaan, logika, dan edukasi melalui Manajemen Skrining',
      });
      // Otomatis selaraskan bank pertanyaan Mobile agar Pakar langsung menyunting isi identik dengan HP
      await api.post(`/api/kb-admin/versions/${created.versi}/sync-mobile-preset`);
      notice = 'Mode Sunting aktif. Seluruh pertanyaan dan alur sudah disamakan dengan aplikasi Android.';
      await loadAll(true);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleAutoSyncDraft() {
    if (!rawDetail || !isEditable || busy) return;
    busy = 'sync';
    error = null;
    notice = null;
    try {
      await api.post(`/api/kb-admin/versions/${rawDetail.meta.versi}/sync-mobile-preset`);
      notice = 'Bank pertanyaan, pilihan jawaban, dan alur adaptif berhasil disamakan penuh dengan aplikasi Android.';
      await loadAll(true);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleSaveQuestion(e: SubmitEvent) {
    e.preventDefault();
    if (!rawDetail || !isEditable || busy) return;
    if (!qLabel.trim() || !qQuestion.trim() || !qExplanation.trim()) {
      error = 'Judul singkat, kalimat pertanyaan, dan penjelasan bantuan untuk pasien wajib diisi.';
      return;
    }
    busy = 'save-q';
    error = null;
    notice = null;
    try {
      const code = qCode || generateNextSymptomCode(effectiveKb?.symptoms ?? []);
      const existingSym = effectiveKb?.symptoms.find((s) => s.code === code);
      const nextByPathway: Record<string, string> = { ...(existingSym?.questionsByPathway ?? {}) };
      if (activeCategory !== 'RED_FLAG' && !qIsRedFlag) {
        if (qPathwayQuestion.trim()) nextByPathway[activeCategory] = qPathwayQuestion.trim();
        else delete nextByPathway[activeCategory];
      }

      const cleanedOptions: SymptomOptionDef[] = (qIsRedFlag ? ANSWER_TYPE_PRESETS.YES_NO : qOptions).map(
        (opt, idx) => ({
          id: opt.id.trim() || `${code.toLowerCase()}_${idx}`,
          label: opt.label.trim(),
          subtitle: opt.subtitle?.trim() || null,
          cfUser: Math.max(0, Math.min(1, Number(opt.cfUser))),
          ...(opt.isHighFever ? { isHighFever: true } : {}),
        })
      );

      let updated = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/symptoms/${code}`,
        {
          question: qQuestion.trim(),
          label: qLabel.trim(),
          explanation: qExplanation.trim(),
          isRedFlag: qIsRedFlag,
          painRegion: qPainRegion || null,
          complaintCategories: qIsRedFlag ? ['RED_FLAG'] : qCategories,
          answerType: qIsRedFlag ? 'YES_NO' : qAnswerType,
          promptHint: qPromptHint.trim() || null,
          options: cleanedOptions,
          questionsByPathway: Object.keys(nextByPathway).length > 0 ? nextByPathway : null,
          femaleReproductiveOnly: qFemaleOnly ? true : null,
        }
      );

      if (!qIsRedFlag && activeCategory !== 'RED_FLAG') {
        const basePathway =
          (updated.pathways ?? MOBILE_DEFAULT_PATHWAYS).find((p) => p.code === activeCategory) ??
          MOBILE_DEFAULT_PATHWAYS.find((p) => p.code === activeCategory);
        if (basePathway) {
          const validCodes = new Set(updated.symptoms.filter((s) => !s.isRedFlag).map((s) => s.code));
          const steps = (basePathway.steps ?? [])
            .filter((st) => validCodes.has(st.symptomCode))
            .map((st) => ({ ...st }));
          const idx = steps.findIndex((st) => st.symptomCode === code);
          if (qInPathway) {
            const hasGate = Boolean(qGateSymptom) || qGatePainLocations.length > 0;
            const nextStep: PathwayStepDefinition = {
              symptomCode: code,
              showIf: hasGate
                ? {
                    ...(qGateSymptom
                      ? {
                          symptomCode: qGateSymptom,
                          minCf: Math.max(0.2, Math.min(1, Math.round(qGateMinPct) / 100)),
                          ...(qGateWhenNegative ? { whenNegative: true } : {}),
                        }
                      : {}),
                    ...(qGatePainLocations.length > 0 ? { painLocations: [...qGatePainLocations] } : {}),
                  }
                : null,
              isCrossSafety: qIsCrossSafety,
            };
            if (idx >= 0) steps[idx] = nextStep;
            else steps.push(nextStep);
          } else if (idx >= 0) {
            steps.splice(idx, 1);
          }
          if (steps.length > 0) {
            const body: PathwayUpdateRequest = {
              label: basePathway.label,
              redFlagPriorityOrder: basePathway.redFlagPriorityOrder,
              durationChips: basePathway.durationChips,
              riskItemCodes: basePathway.riskItemCodes,
              steps,
            };
            updated = await api.put<KbVersionDetail>(
              `/api/kb-admin/versions/${rawDetail.meta.versi}/pathways/${activeCategory}`,
              body
            );
          }
        }
      }

      rawDetail = updated;
      selectedSymCode = code;
      isNewQuestion = false;
      notice = `Pertanyaan "${qLabel.trim()}" berhasil disimpan. Anda dapat langsung mengujinya di tab Simulasi Pasien.`;
      await loadAll(true);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function moveStep(symCode: string, delta: -1 | 1) {
    if (!rawDetail || !isEditable || !activePathway || busy) return;
    const validCodes = new Set((effectiveKb?.symptoms ?? []).filter((s) => !s.isRedFlag).map((s) => s.code));
    const steps = (activePathway.steps ?? [])
      .filter((st) => validCodes.has(st.symptomCode))
      .map((st) => ({ ...st }));
    const idx = steps.findIndex((st) => st.symptomCode === symCode);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= steps.length) return;
    [steps[idx], steps[nextIdx]] = [steps[nextIdx], steps[idx]];
    const seen = new Set<string>();
    for (const st of steps) {
      if (st.showIf?.symptomCode && !seen.has(st.showIf.symptomCode)) {
        st.showIf = st.showIf.painLocations?.length ? { painLocations: st.showIf.painLocations } : null;
      }
      seen.add(st.symptomCode);
    }
    busy = 'reorder';
    error = null;
    try {
      rawDetail = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/pathways/${activeCategory}`,
        {
          label: activePathway.label,
          redFlagPriorityOrder: activePathway.redFlagPriorityOrder,
          durationChips: activePathway.durationChips,
          riskItemCodes: activePathway.riskItemCodes,
          steps,
        }
      );
      notice = `Urutan pertanyaan pada alur ${PATHWAY_HUMAN_META[activeCategory].name} diperbarui.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleSavePathwaySettings(e: SubmitEvent) {
    e.preventDefault();
    if (!rawDetail || !isEditable || !activePathway || busy) return;
    busy = 'pathway-meta';
    error = null;
    notice = null;
    try {
      const validCodes = new Set((effectiveKb?.symptoms ?? []).filter((s) => !s.isRedFlag).map((s) => s.code));
      const steps = (activePathway.steps ?? []).filter((st) => validCodes.has(st.symptomCode));
      rawDetail = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/pathways/${activeCategory}`,
        {
          label: activePathway.label,
          redFlagPriorityOrder: activePathway.redFlagPriorityOrder,
          durationChips: pathwayDurationChips.map((c) => ({ label: c.label.trim(), value: Number(c.value) })),
          riskItemCodes: pathwayRiskIds,
          steps,
        }
      );
      showPathwaySettings = false;
      notice = `Pilihan cepat durasi dan faktor risiko untuk ${PATHWAY_HUMAN_META[activeCategory].name} berhasil disimpan.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleSaveTriage(e: SubmitEvent) {
    e.preventDefault();
    if (!rawDetail || !isEditable || busy) return;
    busy = 'save-triage';
    error = null;
    notice = null;
    try {
      const reminderHours = selectedTriage === 'T1' || trReminder.trim() === '' ? null : Number(trReminder.trim());
      rawDetail = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/triage/${selectedTriage}`,
        {
          name: trName.trim(),
          timeframe: trTimeframe.trim(),
          recommendation: trRec.trim(),
          reminderHours,
          dontList: linesToList(trDontList),
        }
      );
      notice = `Tampilan hasil penanganan "${trName.trim()}" berhasil diperbarui.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleSaveDisease(e: SubmitEvent) {
    e.preventDefault();
    if (!rawDetail || !isEditable || busy) return;
    busy = 'save-disease';
    error = null;
    notice = null;
    try {
      const typical = linesToList(dTypical);
      const causes = linesToList(dCauses);
      const emergency = linesToList(dEmergency);
      const refs = linesToList(dRefs);
      const myths = dMyths
        .map((m) => ({ myth: m.myth.trim(), fact: m.fact.trim() }))
        .filter((m) => m.myth && m.fact);
      rawDetail = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/diseases/${selectedDisease}`,
        {
          name: dName.trim(),
          shortDescription: dShort.trim(),
          triageRange: dRange.trim(),
          relatedSymptoms: dRelated,
          educationDo: linesToList(dDo),
          educationAvoid: linesToList(dAvoid),
          educationSeeDoctor: linesToList(dSeeDoctor),
          ...(dOverview.trim() ? { overview: dOverview.trim() } : {}),
          ...(typical.length > 0 ? { typicalSymptoms: typical } : {}),
          ...(causes.length > 0 ? { causesAndTriggers: causes } : {}),
          ...(emergency.length > 0 ? { emergencySigns: emergency } : {}),
          ...(myths.length > 0 ? { mythsVsFacts: myths } : {}),
          ...(refs.length > 0 ? { references: refs } : {}),
        }
      );
      notice = `Informasi kondisi & edukasi "${dName.trim()}" berhasil disimpan.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleDeleteRule(r: RuleDefinition) {
    if (!rawDetail || !isEditable || busy) return;
    if (!confirm(`Hapus logika penentuan "${formatConclusionHuman(r, humanLookup)}" dari draf?`)) return;
    busy = 'del-rule';
    error = null;
    notice = null;
    try {
      rawDetail = await api.del<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/rules/${r.code}`
      );
      notice = 'Logika penentuan berhasil dihapus dari draf.';
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleSaveGuide(e: SubmitEvent) {
    e.preventDefault();
    if (!rawDetail || !isEditable || busy) return;
    const sections = guideSections
      .map((s) => ({
        heading: s.heading.trim(),
        summary: s.summary.trim() || null,
        points: linesToList(s.pointsText),
      }))
      .filter((s) => s.heading && s.points.length > 0);
    if (!guideTitle.trim() || !guideShort.trim() || sections.length === 0) {
      error = 'Judul panduan, ringkasan singkat, dan minimal 1 bagian berisi judul serta 1 poin wajib diisi.';
      return;
    }
    busy = 'save-guide';
    error = null;
    notice = null;
    try {
      const code = guideCode || generateNextGuideCode((effectiveKb?.educationGuides ?? []).map((g) => g.code));
      const refs = linesToList(guideRefs);
      const myths = guideMyths
        .map((m) => ({ myth: m.myth.trim(), fact: m.fact.trim() }))
        .filter((m) => m.myth && m.fact);
      rawDetail = await api.put<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/education-guides/${code}`,
        {
          category: guideCategory,
          badgeLabel: guideBadge.trim() || 'Panduan Praktis',
          title: guideTitle.trim(),
          shortDescription: guideShort.trim(),
          ...(guideOverview.trim() ? { overview: guideOverview.trim() } : {}),
          readMinutes: Math.max(1, Math.min(30, Number(guideReadMin) || 3)),
          sections,
          ...(myths.length > 0 ? { mythsVsFacts: myths } : {}),
          ...(refs.length > 0 ? { references: refs } : {}),
        }
      );
      guideCode = code;
      notice = `Panduan edukasi "${guideTitle.trim()}" berhasil disimpan ke draf.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleDeleteGuide(code: string, title: string) {
    if (!rawDetail || !isEditable || busy) return;
    if (!confirm(`Hapus panduan edukasi "${title}"?`)) return;
    busy = 'del-guide';
    error = null;
    try {
      rawDetail = await api.del<KbVersionDetail>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/education-guides/${code}`
      );
      startNewGuide();
      notice = `Panduan "${title}" telah dihapus dari draf.`;
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleRunRegression() {
    if (!rawDetail || busy) return;
    busy = 'regression';
    error = null;
    notice = null;
    try {
      const report = await api.post<RegressionReport>(
        `/api/kb-admin/versions/${rawDetail.meta.versi}/regression`
      );
      lastRegression = report;
      await loadAll(true);
      if (report.passed) {
        notice = `Uji keamanan klinis LULUS: deteksi tanda bahaya ${report.redFlagSensitivity}% dan ketepatan penanganan ${report.triageAccuracy}%. Siap divalidasi rekan dokter berbeda.`;
      } else {
        error = 'Uji keamanan klinis belum lulus. Periksa kembali syarat tanda bahaya atau aturan penentuan sebelum menyerahkan ke Admin.';
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  async function handleValidateAndSubmit() {
    if (!rawDetail || busy) return;
    busy = 'validate';
    error = null;
    notice = null;
    try {
      await api.post(`/api/kb-admin/versions/${rawDetail.meta.versi}/validate`);
      notice = 'Validasi dua dokter selesai. Perubahan sekarang berada di antrean pemeriksaan Admin untuk diterbitkan ke aplikasi Android.';
      await loadAll(true);
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = null;
    }
  }

  function togglePainLocInGate(loc: string) {
    if (qGatePainLocations.includes(loc)) {
      qGatePainLocations = qGatePainLocations.filter((l) => l !== loc);
    } else {
      qGatePainLocations = [...qGatePainLocations, loc];
    }
  }

  function toggleCategoryCheck(cat: string) {
    if (qIsRedFlag) return;
    if (qCategories.includes(cat)) {
      if (qCategories.length > 1) qCategories = qCategories.filter((c) => c !== cat);
    } else {
      qCategories = [...qCategories, cat];
    }
  }

  function toggleRelatedSymptom(code: string) {
    if (dRelated.includes(code)) {
      if (dRelated.length > 1) dRelated = dRelated.filter((c) => c !== code);
    } else {
      dRelated = [...dRelated, code];
    }
  }

  function toggleRiskItem(id: string) {
    if (pathwayRiskIds.includes(id)) pathwayRiskIds = pathwayRiskIds.filter((x) => x !== id);
    else pathwayRiskIds = [...pathwayRiskIds, id];
  }

  function toggleSimRedFlag(code: string) {
    if (simRedFlags.includes(code)) simRedFlags = simRedFlags.filter((x) => x !== code);
    else simRedFlags = [...simRedFlags, code];
  }

  function setSimOption(symCode: string, cf: number) {
    simAnswers = { ...simAnswers, [symCode]: cf };
  }
</script>

<section class="playground" aria-labelledby="pg-title">
  <!-- Header Manajemen Skrining -->
  <header class="pg-head">
    <div class="pg-head-copy">
      <div class="pg-title-row">
        <h2 id="pg-title">Manajemen Skrining &amp; Edukasi</h2>
        {#if rawDetail}
          <span class="status-pill" class:draft={isEditable} class:validated={rawDetail.meta.status === 'VALIDATED'}>
            {#if rawDetail.meta.status === 'PUBLISHED'}
              Aktif di Aplikasi Pasien (Versi {rawDetail.meta.versi})
            {:else if rawDetail.meta.status === 'VALIDATED'}
              Menunggu Publikasi Admin (Versi {rawDetail.meta.versi})
            {:else}
              Mode Draf Sunting (Versi {rawDetail.meta.versi})
            {/if}
          </span>
        {/if}
      </div>
      <p>
        Atur setiap langkah pertanyaan, cara pasien menjawab, syarat tampil adaptif, hasil penanganan, logika penentuan,
        hingga panduan edukasi non-obat dalam satu ruang kerja klinis.
      </p>
    </div>

    <div class="pg-head-actions">
      {#if !openDraft}
        <button type="button" class="btn-primary" disabled={busy !== null} onclick={handleStartEditMode}>
          {busy === 'start-draft' ? 'Menyiapkan...' : 'Mulai Mode Sunting'}
        </button>
      {:else}
        {#if isEditable && needsPresetSync}
          <button type="button" class="btn-soft" disabled={busy !== null} onclick={handleAutoSyncDraft}>
            {busy === 'sync' ? 'Menyelaraskan...' : 'Samakan dengan Isi Mobile'}
          </button>
        {/if}
        <button type="button" class="btn-outline" disabled={busy !== null} onclick={handleRunRegression}>
          {busy === 'regression' ? 'Menguji...' : 'Uji Keamanan Klinis'}
        </button>
        {#if openDraft.status === 'DRAFT'}
          <button
            type="button"
            class="btn-primary"
            disabled={busy !== null || !openDraft.ujiRegresiLulus || isCurrentUserContributor}
            title={isCurrentUserContributor
              ? 'Validasi wajib dilakukan oleh rekan dokter yang berbeda dari penyusun draf.'
              : !openDraft.ujiRegresiLulus
                ? 'Jalankan dan luluskan uji keamanan klinis terlebih dahulu.'
                : 'Validasi klinis lalu serahkan ke Admin untuk diterbitkan ke Android'}
            onclick={handleValidateAndSubmit}
          >
            {busy === 'validate' ? 'Memvalidasi...' : 'Validasi & Serahkan ke Admin'}
          </button>
        {/if}
      {/if}
    </div>
  </header>

  {#if notice}
    <div class="alert-bar ok" role="status" aria-live="polite">
      <span>{notice}</span>
      <button type="button" onclick={() => (notice = null)} aria-label="Tutup">&times;</button>
    </div>
  {/if}

  {#if error}
    <div class="alert-bar bad" role="alert">
      <span>{error}</span>
      <button type="button" onclick={() => (error = null)} aria-label="Tutup">&times;</button>
    </div>
  {/if}

  {#if rawDetail?.meta.catatanRevisiAdmin}
    <div class="revision-box" role="alert">
      <strong>Catatan Revisi dari Admin</strong>
      <p>{rawDetail.meta.catatanRevisiAdmin}</p>
    </div>
  {/if}

  {#if loading && !rawDetail}
    <div class="spinner" role="status" aria-label="Memuat manajemen skrining klinis"></div>
  {:else if effectiveKb && rawDetail}
    <!-- Bar Tahapan Persetujuan Klinis (Ringkas & Manusiawi) -->
    <div class="workflow-strip">
      <div class="wf-step" class:done={Boolean(openDraft)} class:now={openDraft?.status === 'DRAFT'}>
        <span class="wf-dot">1</span>
        <div>
          <strong>Penyusunan oleh Pakar</strong>
          <span>
            {#if rawDetail.kontributor.length > 0}
              {rawDetail.kontributor.map((k) => k.nama).join(', ')}
            {:else if openDraft}
              Draf terbuka, belum ada perubahan
            {:else}
              Versi {publishedVersion?.versi ?? 1} aktif di aplikasi pasien
            {/if}
          </span>
        </div>
      </div>

      <div class="wf-step" class:done={Boolean(openDraft?.ujiRegresiLulus)}>
        <span class="wf-dot">2</span>
        <div>
          <strong>Uji Keamanan Otomatis</strong>
          <span>
            {#if openDraft && openDraft.sensitivitasRedFlag !== null}
              {openDraft.ujiRegresiLulus ? 'Lulus' : 'Belum lulus'} (Bahaya {openDraft.sensitivitasRedFlag}%, Ketepatan {openDraft.akurasiTriase}%)
            {:else}
              Wajib deteksi bahaya 100% &amp; ketepatan minimal 90%
            {/if}
          </span>
        </div>
      </div>

      <div class="wf-step" class:done={openDraft?.status === 'VALIDATED'}>
        <span class="wf-dot">3</span>
        <div>
          <strong>Tinjauan Rekan Dokter</strong>
          <span>
            {#if openDraft?.divalidasiDokter}
              Disetujui {openDraft.divalidasiDokter}
            {:else if openDraft && isCurrentUserContributor}
              Menunggu rekan dokter lain
            {:else if openDraft}
              Anda dapat meninjau draf ini
            {:else}
              Pemeriksaan silang dua dokter
            {/if}
          </span>
        </div>
      </div>

      <div class="wf-step" class:now={openDraft?.status === 'VALIDATED'}>
        <span class="wf-dot">4</span>
        <div>
          <strong>Publikasi Admin ke Aplikasi</strong>
          <span>
            {#if openDraft?.status === 'VALIDATED'}
              Menunggu persetujuan akhir Admin
            {:else}
              Otomatis diperbarui di aplikasi Android
            {/if}
          </span>
        </div>
      </div>
    </div>

    {#if lastRegression}
      <div class="reg-summary" class:ok={lastRegression.passed} class:bad={!lastRegression.passed}>
        <strong>Hasil Uji Keamanan Klinis: {lastRegression.passed ? 'Lulus' : 'Belum Lulus'}</strong>
        <span>
          Sensitivitas tanda bahaya {lastRegression.redFlagSensitivity}% &bull; Ketepatan penanganan {lastRegression.triageAccuracy}%
          dari {lastRegression.totalVignettes} skenario pasien
        </span>
      </div>
    {/if}

    <!-- Segmented Control 5 Ruang Kerja Klinis -->
    <div class="segmented-bar" role="tablist" aria-label="Ruang kerja manajemen skrining">
      {#each [
        { id: 'alur', label: 'Alur & Pertanyaan' },
        { id: 'hasil', label: 'Hasil & Penanganan' },
        { id: 'logika', label: `Logika Penentuan (${effectiveKb.rules.length})` },
        { id: 'edukasi', label: `Panduan Edukasi (${effectiveKb.educationGuides?.length ?? 0})` },
        { id: 'simulasi', label: 'Simulasi Pasien' },
      ] as tab (tab.id)}
        <button
          type="button"
          role="tab"
          class="seg-btn"
          class:active={activeTab === tab.id}
          aria-selected={activeTab === tab.id}
          onclick={() => (activeTab = tab.id as PlaygroundTab)}
        >
          {tab.label}
        </button>
      {/each}
    </div>

    <!-- ===================================================== TAB 1: ALUR & PERTANYAAN -->
    {#if activeTab === 'alur'}
      <div class="cat-strip" role="tablist" aria-label="Kategori keluhan utama">
        {#each CATEGORY_ORDER as cat (cat)}
          <button
            type="button"
            role="tab"
            class="cat-pill-card"
            class:active={activeCategory === cat}
            class:rf={cat === 'RED_FLAG'}
            aria-selected={activeCategory === cat}
            onclick={() => switchCategory(cat)}
          >
            <div class="cat-top-row">
              <strong>{PATHWAY_HUMAN_META[cat].name}</strong>
              <span class="count-bubble">{countQuestionsInCategory(cat)}</span>
            </div>
            <span class="cat-sub">{PATHWAY_HUMAN_META[cat].badge}</span>
          </button>
        {/each}
      </div>

      <div class="pathway-banner" class:rf={activeCategory === 'RED_FLAG'}>
        <div>
          <h3>{PATHWAY_HUMAN_META[activeCategory].title}</h3>
          <p>{PATHWAY_HUMAN_META[activeCategory].desc}</p>
        </div>
        <div class="pathway-banner-btns">
          {#if activeCategory !== 'RED_FLAG' && isEditable}
            <button type="button" class="btn-outline sm" onclick={() => (showPathwaySettings = !showPathwaySettings)}>
              {showPathwaySettings ? 'Tutup Pengaturan Langkah Akhir' : 'Atur Durasi & Faktor Risiko'}
            </button>
          {/if}
          {#if isEditable}
            <button type="button" class="btn-primary sm" onclick={startNewQuestion}>
              + Tambah Pertanyaan
            </button>
          {/if}
        </div>
      </div>

      {#if showPathwaySettings && activeCategory !== 'RED_FLAG' && isEditable}
        <form class="settings-drawer" onsubmit={handleSavePathwaySettings}>
          <div class="drawer-col">
            <div class="drawer-head">
              <strong>Pilihan Cepat Lama Keluhan di Aplikasi</strong>
              <button
                type="button"
                class="mini-btn"
                onclick={() => (pathwayDurationChips = [...pathwayDurationChips, { label: '', value: 7 }])}
              >
                + Tambah
              </button>
            </div>
            {#each pathwayDurationChips as chip, idx (idx)}
              <div class="chip-edit-row">
                <input type="text" placeholder="Contoh: 7-13 hari" bind:value={chip.label} />
                <input type="number" min="0" max="365" bind:value={chip.value} />
                <span class="unit-text">hari</span>
                <button
                  type="button"
                  class="icon-del"
                  disabled={pathwayDurationChips.length <= 2}
                  onclick={() => (pathwayDurationChips = pathwayDurationChips.filter((_, i) => i !== idx))}
                >
                  &times;
                </button>
              </div>
            {/each}
          </div>

          <div class="drawer-col">
            <div class="drawer-head">
              <strong>Faktor Risiko yang Ditanyakan di Akhir Alur</strong>
            </div>
            <div class="risk-check-list">
              {#each RISK_ITEM_CATALOG as item (item.id)}
                <label class="risk-check-item" class:checked={pathwayRiskIds.includes(item.id)}>
                  <input
                    type="checkbox"
                    checked={pathwayRiskIds.includes(item.id)}
                    onchange={() => toggleRiskItem(item.id)}
                  />
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </div>
                </label>
              {/each}
            </div>
          </div>

          <div class="drawer-foot">
            <button type="submit" class="btn-primary sm" disabled={busy !== null}>
              Simpan Pengaturan Langkah Akhir
            </button>
          </div>
        </form>
      {/if}

      <div class="alur-layout">
        <!-- Daftar Langkah -->
        <aside class="steps-card">
          <div class="steps-head">
            <strong>Urutan Pertanyaan ({categoryQuestions.length})</strong>
            <span>{activeCategory === 'RED_FLAG' ? 'Wajib Pertama' : 'Urutan di Aplikasi'}</span>
          </div>

          <div class="steps-list">
            {#each categoryQuestions as item, idx (item.symptom.code)}
              <div
                class="step-item"
                class:selected={!isNewQuestion && selectedSymCode === item.symptom.code}
                class:rf={item.symptom.isRedFlag}
              >
                <button type="button" class="step-select" onclick={() => selectSymptom(item.symptom)}>
                  <div class="step-meta-top">
                    {#if item.stepIndex !== null}
                      <span class="step-num-pill">Langkah {item.stepIndex}</span>
                    {:else}
                      <span class="step-num-pill muted">Tambahan</span>
                    {/if}
                    <span class="step-type-pill">{ANSWER_TYPE_HUMAN[resolveAnswerTypeCode(item.symptom)].short}</span>
                  </div>
                  <strong class="step-title">{item.symptom.label}</strong>
                  <div class="step-chips">
                    {#if item.symptom.isRedFlag}
                      <span class="mini-tag red">Langsung ke IGD</span>
                    {/if}
                    {#if item.symptom.femaleReproductiveOnly}
                      <span class="mini-tag neutral">Perempuan 12-50 thn</span>
                    {/if}
                    {#if item.step?.showIf}
                      <span class="mini-tag amber">
                        {formatGateSentence(item.step.showIf, humanLookup.symptomLabel)}
                      </span>
                    {/if}
                    {#if item.step?.isCrossSafety}
                      <span class="mini-tag blue">Cek keselamatan lintas alur</span>
                    {/if}
                  </div>
                </button>

                {#if isEditable && activeCategory !== 'RED_FLAG' && item.inPathway}
                  <div class="order-col">
                    <button
                      type="button"
                      aria-label="Geser ke atas"
                      disabled={idx === 0 || busy !== null}
                      onclick={() => moveStep(item.symptom.code, -1)}
                    >
                      &uarr;
                    </button>
                    <button
                      type="button"
                      aria-label="Geser ke bawah"
                      disabled={idx >= (activePathway?.steps?.length ?? 1) - 1 || busy !== null}
                      onclick={() => moveStep(item.symptom.code, 1)}
                    >
                      &darr;
                    </button>
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </aside>

        <!-- Editor + Live Phone Preview -->
        <div class="editor-card">
          <div class="editor-top">
            <div>
              <h3>{isNewQuestion ? 'Tambah Pertanyaan Baru' : `Atur Pertanyaan: ${qLabel || 'Pilih langkah'}`}</h3>
              <p>
                {isEditable
                  ? 'Semua perubahan langsung terlihat di pratinjau aplikasi di sebelah kanan.'
                  : 'Mode tinjauan hanya baca. Klik "Mulai Mode Sunting" di atas untuk mengedit.'}
              </p>
            </div>
          </div>

          <div class="editor-split">
            <form class="editor-form" onsubmit={handleSaveQuestion}>
              <label class="field">
                <span>Judul Ringkas Gejala</span>
                <input
                  type="text"
                  bind:value={qLabel}
                  disabled={!isEditable || busy !== null}
                  placeholder="Contoh: Rasa panas naik di belakang tulang dada"
                />
              </label>

              <div class="toggle-grid">
                <label class="toggle-card" class:danger={qIsRedFlag}>
                  <input
                    type="checkbox"
                    checked={qIsRedFlag}
                    disabled={!isEditable || busy !== null}
                    onchange={(e) => {
                      const checked = e.currentTarget.checked;
                      qIsRedFlag = checked;
                      if (checked) {
                        qAnswerType = 'YES_NO';
                        qOptions = ANSWER_TYPE_PRESETS.YES_NO.map((o) => ({ ...o }));
                        qCategories = ['RED_FLAG'];
                        qInPathway = false;
                        qGateSymptom = '';
                        qGatePainLocations = [];
                      } else {
                        qCategories = activeCategory === 'RED_FLAG' ? ['ABDOMINAL_PAIN'] : [activeCategory];
                      }
                    }}
                  />
                  <div>
                    <strong>Tanda Bahaya Darurat</strong>
                    <span>Otomatis mengarahkan ke IGD dan selalu memakai pilihan Ya / Tidak.</span>
                  </div>
                </label>

                <label class="toggle-card">
                  <input type="checkbox" bind:checked={qFemaleOnly} disabled={!isEditable || busy !== null} />
                  <div>
                    <strong>Khusus Perempuan 12-50 Tahun</strong>
                    <span>Hanya ditanyakan pada pasien perempuan usia reproduktif.</span>
                  </div>
                </label>
              </div>

              <label class="field">
                <span>Kalimat Pertanyaan di Aplikasi Android</span>
                <textarea
                  rows="2"
                  bind:value={qQuestion}
                  disabled={!isEditable || busy !== null}
                  placeholder="Tulis dalam bahasa yang mudah dipahami pasien awam..."
                ></textarea>
              </label>

              {#if !qIsRedFlag && activeCategory !== 'RED_FLAG'}
                <label class="field">
                  <span>Variasi Kalimat Khusus untuk Alur {PATHWAY_HUMAN_META[activeCategory].name} (Opsional)</span>
                  <textarea
                    rows="2"
                    bind:value={qPathwayQuestion}
                    disabled={!isEditable || busy !== null}
                    placeholder="Kosongkan bila memakai kalimat pertanyaan utama di atas."
                  ></textarea>
                </label>
              {/if}

              <label class="field">
                <span>Penjelasan Bantuan (Saat Pasien Mengetuk Ikon Info)</span>
                <textarea
                  rows="2"
                  bind:value={qExplanation}
                  disabled={!isEditable || busy !== null}
                  placeholder="Beri contoh sederhana agar pasien yakin saat menjawab."
                ></textarea>
              </label>

              <div class="grid-2">
                <label class="field">
                  <span>Area Tubuh pada Peta Anatomi</span>
                  <select bind:value={qPainRegion} disabled={!isEditable || busy !== null}>
                    {#each PAIN_REGION_OPTIONS as opt (opt.value)}
                      <option value={opt.value}>{opt.label}</option>
                    {/each}
                  </select>
                </label>

                {#if !qIsRedFlag}
                  <div class="field">
                    <span>Muncul di Kategori Keluhan</span>
                    <div class="check-pills">
                      {#each CATEGORY_ORDER.filter((c) => c !== 'RED_FLAG') as c (c)}
                        <label class="check-pill" class:on={qCategories.includes(c)}>
                          <input
                            type="checkbox"
                            checked={qCategories.includes(c)}
                            disabled={!isEditable || busy !== null}
                            onchange={() => toggleCategoryCheck(c)}
                          />
                          <span>{PATHWAY_HUMAN_META[c].name}</span>
                        </label>
                      {/each}
                    </div>
                  </div>
                {/if}
              </div>

              <!-- Cara Pasien Menjawab & Bobot Keyakinan -->
              <div class="sub-panel">
                <div class="sub-panel-head">
                  <div>
                    <h4>Cara Pasien Menjawab &amp; Bobot Keyakinan</h4>
                    <p>
                      {qIsRedFlag
                        ? 'Tanda bahaya darurat selalu memakai pilihan Ya / Tidak tanpa skor keyakinan.'
                        : 'Pilih gaya tampilan jawaban di aplikasi dan atur persentase keyakinan tiap pilihan.'}
                    </p>
                  </div>
                  {#if !qIsRedFlag && isEditable}
                    <button
                      type="button"
                      class="mini-btn"
                      onclick={() => (qOptions = ANSWER_TYPE_PRESETS[qAnswerType].map((o) => ({ ...o })))}
                    >
                      Kembalikan Standar
                    </button>
                  {/if}
                </div>

                <div class="grid-2">
                  <label class="field">
                    <span>Model Input Jawaban</span>
                    <select
                      value={qAnswerType}
                      disabled={!isEditable || qIsRedFlag || busy !== null}
                      onchange={(e) => {
                        const next = e.currentTarget.value as AnswerTypeCode;
                        qAnswerType = next;
                        qOptions = ANSWER_TYPE_PRESETS[next].map((o) => ({ ...o }));
                      }}
                    >
                      {#each Object.entries(ANSWER_TYPE_HUMAN) as [key, meta] (key)}
                        <option value={key}>{meta.label}</option>
                      {/each}
                    </select>
                  </label>

                  {#if qAnswerType === 'FREQUENCY'}
                    <label class="field">
                      <span>Petunjuk Singkat Frekuensi</span>
                      <input
                        type="text"
                        bind:value={qPromptHint}
                        disabled={!isEditable || busy !== null}
                        placeholder="Contoh: Berapa hari dalam seminggu?"
                      />
                    </label>
                  {/if}
                </div>

                <div class="opt-stack">
                  {#each qOptions as opt, idx (idx)}
                    <div class="opt-row">
                      <input
                        type="text"
                        bind:value={opt.label}
                        placeholder="Pilihan jawaban"
                        disabled={!isEditable || qIsRedFlag || busy !== null}
                      />
                      <input
                        type="text"
                        bind:value={opt.subtitle}
                        placeholder="Keterangan singkat (opsional)"
                        disabled={!isEditable || qIsRedFlag || busy !== null}
                      />
                      <div class="pct-input-wrap">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="10"
                          value={Math.round(Number(opt.cfUser) * 100)}
                          disabled={!isEditable || qIsRedFlag || busy !== null}
                          oninput={(e) => {
                            const pct = Math.max(0, Math.min(100, Number(e.currentTarget.value) || 0));
                            opt.cfUser = Math.round(pct) / 100;
                          }}
                        />
                        <span>%</span>
                      </div>
                      <span class="opt-badge" class:pos={Number(opt.cfUser) >= 0.2}>
                        {Number(opt.cfUser) >= 0.2 ? 'Aktif' : 'Tidak'}
                      </span>
                      {#if !qIsRedFlag && isEditable}
                        <button
                          type="button"
                          class="icon-del"
                          disabled={qOptions.length <= 2}
                          onclick={() => (qOptions = qOptions.filter((_, i) => i !== idx))}
                        >
                          &times;
                        </button>
                      {/if}
                    </div>
                  {/each}
                  {#if !qIsRedFlag && isEditable}
                    <button
                      type="button"
                      class="mini-btn self-start"
                      onclick={() =>
                        (qOptions = [
                          ...qOptions,
                          { id: `${qCode.toLowerCase()}_${qOptions.length}`, label: '', subtitle: '', cfUser: 0.6 },
                        ])}
                    >
                      + Tambah Pilihan Jawaban
                    </button>
                  {/if}
                </div>
              </div>

              <!-- Syarat Tampil Adaptif -->
              {#if !qIsRedFlag && activeCategory !== 'RED_FLAG'}
                <div class="sub-panel">
                  <div class="sub-panel-head">
                    <div>
                      <h4>Syarat Tampil pada Alur {PATHWAY_HUMAN_META[activeCategory].name}</h4>
                      <p>Tentukan kapan pertanyaan ini perlu ditanyakan agar alur pasien tetap ringkas dan tepat sasaran.</p>
                    </div>
                  </div>

                  <div class="toggle-grid">
                    <label class="toggle-card">
                      <input type="checkbox" bind:checked={qInPathway} disabled={!isEditable || busy !== null} />
                      <div>
                        <strong>Tanyakan di Alur Ini</strong>
                        <span>Hapus centang jika hanya ingin menyimpannya di luar urutan utama.</span>
                      </div>
                    </label>
                    <label class="toggle-card">
                      <input
                        type="checkbox"
                        bind:checked={qIsCrossSafety}
                        disabled={!isEditable || !qInPathway || busy !== null}
                      />
                      <div>
                        <strong>Pemeriksaan Keselamatan Lintas Alur</strong>
                        <span>Ditandai khusus sebagai skrining pencegahan keterlambatan bahaya.</span>
                      </div>
                    </label>
                  </div>

                  {#if qInPathway}
                    <div class="grid-2">
                      <label class="field">
                        <span>Bergantung pada Pertanyaan Sebelumnya</span>
                        <select bind:value={qGateSymptom} disabled={!isEditable || busy !== null}>
                          <option value="">Tidak bergantung (selalu tampil)</option>
                          {#each earlierGateOptions as cand (cand.code)}
                            <option value={cand.code}>{cand.label}</option>
                          {/each}
                        </select>
                      </label>

                      {#if qGateSymptom}
                        <label class="field">
                          <span>Kondisi Pemicu</span>
                          <select
                            value={qGateWhenNegative ? 'NEG' : 'POS'}
                            disabled={!isEditable || busy !== null}
                            onchange={(e) => (qGateWhenNegative = e.currentTarget.value === 'NEG')}
                          >
                            <option value="POS">Muncul jika dijawab aktif (minimal {qGateMinPct}%)</option>
                            <option value="NEG">Muncul jika dijawab tidak dialami</option>
                          </select>
                        </label>
                      {/if}
                    </div>

                    {#if activeCategory === 'ABDOMINAL_PAIN'}
                      <div class="field">
                        <span>Batasi Hanya untuk Lokasi Nyeri Tertentu (Kosongkan untuk semua lokasi)</span>
                        <div class="check-pills">
                          {#each Object.entries(PAIN_LOCATION_HUMAN) as [locKey, meta] (locKey)}
                            <label class="check-pill" class:on={qGatePainLocations.includes(locKey)}>
                              <input
                                type="checkbox"
                                checked={qGatePainLocations.includes(locKey)}
                                disabled={!isEditable || busy !== null}
                                onchange={() => togglePainLocInGate(locKey)}
                              />
                              <span>{meta.label}</span>
                            </label>
                          {/each}
                        </div>
                      </div>
                    {/if}
                  {/if}
                </div>
              {/if}

              <!-- Logika yang Terhubung -->
              <div class="sub-panel">
                <div class="sub-panel-head">
                  <div>
                    <h4>Logika Penentuan yang Menggunakan Pertanyaan Ini ({linkedRules.length})</h4>
                    <p>Klik untuk menambah atau mengubah dampak jawaban pasien terhadap dugaan kondisi dan tingkat penanganan.</p>
                  </div>
                  {#if isEditable && !isNewQuestion}
                    <button
                      type="button"
                      class="mini-btn"
                      onclick={() => (ruleModalState = { open: true, rule: null, defaultSym: qCode })}
                    >
                      + Tambah Logika
                    </button>
                  {/if}
                </div>

                {#if linkedRules.length === 0}
                  <p class="muted-empty">Belum ada logika penentuan yang memakai pertanyaan ini.</p>
                {:else}
                  <div class="linked-list">
                    {#each linkedRules as r (r.code)}
                      <div class="linked-row">
                        <div>
                          <span class="mini-tag blue">{RULE_TYPE_HUMAN[r.type].short}</span>
                          <p>
                            <strong>JIKA</strong> {formatRuleSentence(r.premises, humanLookup)}
                            <strong>MAKA</strong> {formatConclusionHuman(r, humanLookup)}
                          </p>
                        </div>
                        {#if isEditable}
                          <button
                            type="button"
                            class="mini-btn"
                            onclick={() => (ruleModalState = { open: true, rule: r, defaultSym: null })}
                          >
                            Sunting
                          </button>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              {#if isEditable}
                <div class="form-foot">
                  <span>Diperbarui {formatWibTimestamp(rawDetail.meta.updatedAt)}</span>
                  <button type="submit" class="btn-primary" disabled={busy !== null}>
                    {busy === 'save-q' ? 'Menyimpan...' : isNewQuestion ? 'Simpan Pertanyaan Baru' : 'Simpan Perubahan'}
                  </button>
                </div>
              {/if}
            </form>

            <!-- Pratinjau Langsung Layar HP Android -->
            <aside class="phone-preview-wrap" aria-label="Pratinjau tampilan di aplikasi Android">
              <div class="phone-frame">
                <div class="phone-notch"></div>
                <div class="phone-top">
                  <span class="phone-step-pill">
                    {qIsRedFlag ? 'Cek Tanda Bahaya' : `Alur ${PATHWAY_HUMAN_META[activeCategory].name}`}
                  </span>
                  <span class="phone-preview-tag">Pratinjau Aplikasi</span>
                </div>
                <div class="phone-body">
                  <h4>{qPathwayQuestion.trim() || qQuestion.trim() || 'Kalimat pertanyaan akan tampil di sini.'}</h4>
                  {#if qExplanation.trim()}
                    <p class="phone-help">{qExplanation.trim()}</p>
                  {/if}
                  {#if qAnswerType === 'FREQUENCY' && qPromptHint.trim()}
                    <span class="phone-hint">{qPromptHint.trim()}</span>
                  {/if}
                  <div class="phone-options">
                    {#each qOptions as opt, idx (idx)}
                      <div class="phone-opt-card" class:highlight={idx === qOptions.length - 1 && Number(opt.cfUser) >= 0.2}>
                        <strong>{opt.label || `Pilihan ${idx + 1}`}</strong>
                        {#if opt.subtitle}
                          <span>{opt.subtitle}</span>
                        {/if}
                      </div>
                    {/each}
                  </div>
                </div>
                <div class="phone-cta">Lanjut</div>
              </div>
            </aside>
          </div>
        </div>
      </div>

    <!-- ===================================================== TAB 2: HASIL & PENANGANAN -->
    {:else if activeTab === 'hasil'}
      <div class="hasil-grid">
        <!-- 3 Tingkat Penanganan -->
        <div class="card-block">
          <div class="block-head">
            <h3>Tingkat Penanganan (Triase)</h3>
            <p>Atur rekomendasi utama, batas waktu, jadwal pengingat kontrol, dan daftar larangan di layar hasil pasien.</p>
          </div>

          <div class="pill-switcher">
            {#each effectiveKb.triageLevels as t (t.code)}
              <button
                type="button"
                class="pill-sw"
                class:active={selectedTriage === t.code}
                onclick={() => hydrateTriage(t.code)}
              >
                {t.name}
              </button>
            {/each}
          </div>

          <form class="stack-form" onsubmit={handleSaveTriage}>
            <label class="field">
              <span>Judul Tingkat Penanganan</span>
              <input type="text" bind:value={trName} disabled={!isEditable || busy !== null} />
            </label>
            <label class="field">
              <span>Batas Waktu Tindakan</span>
              <input type="text" bind:value={trTimeframe} disabled={!isEditable || busy !== null} />
            </label>
            <label class="field">
              <span>Rekomendasi Utama untuk Pasien</span>
              <textarea rows="3" bind:value={trRec} disabled={!isEditable || busy !== null}></textarea>
            </label>
            {#if selectedTriage !== 'T1'}
              <label class="field">
                <span>Jadwal Pengingat Cek Ulang di Aplikasi (Jam)</span>
                <input
                  type="number"
                  min="1"
                  max="168"
                  bind:value={trReminder}
                  placeholder="Contoh: 12 atau 24"
                  disabled={!isEditable || busy !== null}
                />
              </label>
            {:else}
              <p class="inline-note">Kondisi Gawat Darurat tidak memakai pengingat tunda karena pasien wajib segera ke IGD.</p>
            {/if}
            <label class="field">
              <span>Hal yang Tidak Boleh Dilakukan (1 baris per poin)</span>
              <textarea rows="3" bind:value={trDontList} disabled={!isEditable || busy !== null}></textarea>
            </label>
            {#if isEditable}
              <div class="form-foot">
                <span></span>
                <button type="submit" class="btn-primary sm" disabled={busy !== null}>
                  {busy === 'save-triage' ? 'Menyimpan...' : 'Simpan Hasil Penanganan'}
                </button>
              </div>
            {/if}
          </form>
        </div>

        <!-- 5 Kondisi Dugaan & Edukasi -->
        <div class="card-block">
          <div class="block-head">
            <h3>Kondisi Dugaan &amp; Edukasi Non-Obat</h3>
            <p>Sunting nama kondisi, gejala khas, penjelasan medis awam, dan panduan perawatan mandiri.</p>
          </div>

          <div class="pill-switcher">
            {#each effectiveKb.diseases as d (d.code)}
              <button
                type="button"
                class="pill-sw"
                class:active={selectedDisease === d.code}
                onclick={() => hydrateDisease(d.code)}
              >
                {d.name}
              </button>
            {/each}
          </div>

          <form class="stack-form" onsubmit={handleSaveDisease}>
            <div class="grid-2">
              <label class="field">
                <span>Nama Kondisi</span>
                <input type="text" bind:value={dName} disabled={!isEditable || busy !== null} />
              </label>
              <label class="field">
                <span>Rentang Penanganan Umum</span>
                <input
                  type="text"
                  placeholder="Contoh: Perawatan Mandiri sampai Konsultasi Dokter"
                  bind:value={dRange}
                  disabled={!isEditable || busy !== null}
                />
              </label>
            </div>
            <label class="field">
              <span>Ringkasan Singkat</span>
              <textarea rows="2" bind:value={dShort} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Penjelasan Mendalam untuk Halaman Edukasi</span>
              <textarea rows="3" bind:value={dOverview} disabled={!isEditable || busy !== null}></textarea>
            </label>

            <div class="field">
              <span>Gejala yang Berkaitan dengan Kondisi Ini</span>
              <div class="check-pills">
                {#each [...effectiveKb.symptoms.filter((s) => !s.isRedFlag)].sort((a, b) => a.label.localeCompare(b.label, 'id')) as sym (sym.code)}
                  <label class="check-pill" class:on={dRelated.includes(sym.code)}>
                    <input
                      type="checkbox"
                      checked={dRelated.includes(sym.code)}
                      disabled={!isEditable || busy !== null}
                      onchange={() => toggleRelatedSymptom(sym.code)}
                    />
                    <span>{sym.label}</span>
                  </label>
                {/each}
              </div>
            </div>

            <label class="field">
              <span>Yang Boleh Dilakukan (1 baris per poin, tanpa obat)</span>
              <textarea rows="3" bind:value={dDo} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Yang Sebaiknya Dihindari (1 baris per poin)</span>
              <textarea rows="3" bind:value={dAvoid} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Gejala Khas yang Sering Muncul (1 baris per poin)</span>
              <textarea rows="3" bind:value={dTypical} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Penyebab &amp; Pemicu Umum (1 baris per poin)</span>
              <textarea rows="3" bind:value={dCauses} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Kapan Harus Memeriksakan Diri ke Dokter (1 baris per poin)</span>
              <textarea rows="3" bind:value={dSeeDoctor} disabled={!isEditable || busy !== null}></textarea>
            </label>
            <label class="field">
              <span>Tanda Bahaya IGD Khusus Kondisi Ini (1 baris per poin)</span>
              <textarea rows="2" bind:value={dEmergency} disabled={!isEditable || busy !== null}></textarea>
            </label>

            <div class="sub-editor-box">
              <div class="sub-editor-head">
                <span>Mitos vs Fakta ({dMyths.length})</span>
                {#if isEditable}
                  <button type="button" class="mini-btn" onclick={addDiseaseMyth}>+ Tambah</button>
                {/if}
              </div>
              {#each dMyths as m, idx (idx)}
                <div class="myth-edit-row">
                  <input
                    type="text"
                    placeholder="Mitos umum di masyarakat..."
                    bind:value={m.myth}
                    disabled={!isEditable || busy !== null}
                  />
                  <input
                    type="text"
                    placeholder="Fakta medis yang benar..."
                    bind:value={m.fact}
                    disabled={!isEditable || busy !== null}
                  />
                  {#if isEditable}
                    <button type="button" class="icon-del" aria-label="Hapus mitos" onclick={() => removeDiseaseMyth(idx)}>
                      &times;
                    </button>
                  {/if}
                </div>
              {/each}
            </div>

            <label class="field">
              <span>Referensi Pedoman Klinis (1 baris per sumber)</span>
              <textarea rows="2" bind:value={dRefs} disabled={!isEditable || busy !== null}></textarea>
            </label>

            {#if isEditable}
              <div class="form-foot">
                <span></span>
                <button type="submit" class="btn-primary sm" disabled={busy !== null}>
                  {busy === 'save-disease' ? 'Menyimpan...' : 'Simpan Kondisi & Edukasi'}
                </button>
              </div>
            {/if}
          </form>
        </div>
      </div>

    <!-- ===================================================== TAB 3: LOGIKA PENENTUAN -->
    {:else if activeTab === 'logika'}
      <div class="card-block">
        <div class="logic-toolbar">
          <div class="pill-switcher">
            {#each [
              { id: 'ALL', label: `Semua (${effectiveKb.rules.length})` },
              { id: 'RED_FLAG', label: 'Tanda Bahaya' },
              { id: 'DIAGNOSIS', label: 'Dugaan Kondisi' },
              { id: 'TRIAGE', label: 'Penanganan' },
              { id: 'DEFAULT', label: 'Bawaan' },
            ] as f (f.id)}
              <button
                type="button"
                class="pill-sw"
                class:active={logicFilter === f.id}
                onclick={() => (logicFilter = f.id as typeof logicFilter)}
              >
                {f.label}
              </button>
            {/each}
          </div>

          <div class="logic-toolbar-right">
            <input type="search" placeholder="Cari gejala, kondisi, atau alasan..." bind:value={logicQuery} />
            {#if isEditable}
              <button
                type="button"
                class="btn-primary sm"
                onclick={() => (ruleModalState = { open: true, rule: null, defaultSym: null })}
              >
                + Tambah Logika &amp; Syarat
              </button>
            {:else}
              <button
                type="button"
                class="btn-primary sm"
                disabled={busy !== null}
                onclick={handleStartEditMode}
              >
                {busy === 'start-draft' ? 'Menyiapkan...' : 'Buat Draf untuk Tambah Syarat'}
              </button>
            {/if}
          </div>
        </div>

        <div class="logic-cards">
          {#each filteredRules as r (r.code)}
            <article class="logic-card" class:rf={r.type === 'RED_FLAG'}>
              <div class="logic-card-head">
                <div class="logic-badges">
                  <span class="mini-tag" class:red={r.type === 'RED_FLAG'} class:blue={r.type === 'DIAGNOSIS'} class:amber={r.type === 'TRIAGE'} class:neutral={r.type === 'DEFAULT'}>
                    {RULE_TYPE_HUMAN[r.type].title}
                  </span>
                  <span class="prio-label">Urutan {r.priority}</span>
                </div>
                {#if isEditable}
                  <div class="logic-actions">
                    <button
                      type="button"
                      class="mini-btn"
                      onclick={() => (ruleModalState = { open: true, rule: r, defaultSym: null })}
                    >
                      Sunting
                    </button>
                    <button type="button" class="del-pill" disabled={busy !== null} onclick={() => handleDeleteRule(r)}>
                      Hapus
                    </button>
                  </div>
                {/if}
              </div>

              <div class="sentence-box">
                <div class="sentence-line">
                  <span class="kw-if">JIKA</span>
                  <span>{formatRuleSentence(r.premises, humanLookup)}</span>
                </div>
                <div class="sentence-line">
                  <span class="kw-then">MAKA</span>
                  <strong>{formatConclusionHuman(r, humanLookup)}</strong>
                </div>
              </div>

              {#if r.type === 'DIAGNOSIS' && r.cfPakar !== undefined && r.cfPakar !== null}
                <div class="cf-bar-wrap">
                  <span>Keyakinan Pakar</span>
                  <div class="cf-bar"><div class="cf-fill" style={`width:${Math.round(r.cfPakar * 100)}%`}></div></div>
                  <strong>{Math.round(r.cfPakar * 100)}%</strong>
                </div>
              {/if}

              <p class="logic-expl">{r.explanation}</p>
            </article>
          {/each}
        </div>
      </div>

    <!-- ===================================================== TAB 4: PANDUAN EDUKASI -->
    {:else if activeTab === 'edukasi'}
      {@const allGuides = effectiveKb.educationGuides ?? []}
      <div class="edu-layout">
        <aside class="steps-card">
          <div class="steps-head">
            <strong>Panduan Edukasi ({allGuides.length})</strong>
            {#if isEditable}
              <button type="button" class="mini-btn" onclick={startNewGuide}>+ Baru</button>
            {/if}
          </div>
          {#if allGuides.length === 0}
            <p class="muted-empty">Belum ada panduan edukasi.</p>
          {:else}
            <div class="steps-list">
              {#each allGuides as g (g.code)}
                <div class="step-item" class:selected={guideCode === g.code}>
                  <button type="button" class="step-select" onclick={() => hydrateGuide(g)}>
                    <span class="step-type-pill">{g.badgeLabel}</span>
                    <strong class="step-title">{g.title}</strong>
                    <span class="guide-min">{g.readMinutes} menit baca · {g.sections.length} bagian</span>
                  </button>
                  {#if isEditable && rawDetail.educationGuides.some((x) => x.code === g.code)}
                    <button type="button" class="icon-del" onclick={() => handleDeleteGuide(g.code, g.title)}>
                      &times;
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </aside>

        <form class="card-block stack-form" onsubmit={handleSaveGuide}>
          <div class="block-head">
            <h3>{allGuides.some((g) => g.code === guideCode) ? 'Sunting Panduan Edukasi' : 'Buat Panduan Edukasi Baru'}</h3>
            <p>Semua panduan bersifat edukatif dan non-obat (tanpa rekomendasi dosis atau merek obat). Perubahan langsung sinkron ke aplikasi Android setelah diterbitkan Admin.</p>
          </div>
          <div class="grid-2">
            <label class="field">
              <span>Kategori Tab Edukasi</span>
              <select bind:value={guideCategory} disabled={!isEditable || busy !== null}>
                <option value="PRACTICAL">Panduan Praktis</option>
                <option value="NUTRITION">Pola Makan &amp; Hidrasi</option>
                <option value="SAFETY">Keselamatan &amp; IGD</option>
                <option value="DISEASE">Gangguan Pencernaan</option>
              </select>
            </label>
            <label class="field">
              <span>Label Topik</span>
              <input type="text" bind:value={guideBadge} disabled={!isEditable || busy !== null} />
            </label>
          </div>
          <div class="grid-2">
            <label class="field">
              <span>Judul Panduan</span>
              <input
                type="text"
                bind:value={guideTitle}
                placeholder="Contoh: Posisi Tidur Nyaman Saat Asam Lambung Kambuh"
                disabled={!isEditable || busy !== null}
              />
            </label>
            <label class="field">
              <span>Perkiraan Waktu Baca (Menit)</span>
              <input type="number" min="1" max="30" bind:value={guideReadMin} disabled={!isEditable || busy !== null} />
            </label>
          </div>
          <label class="field">
            <span>Ringkasan Singkat (tampil di kartu daftar)</span>
            <textarea rows="2" bind:value={guideShort} disabled={!isEditable || busy !== null}></textarea>
          </label>
          <label class="field">
            <span>Pengantar Lengkap (tampil di atas artikel detail)</span>
            <textarea rows="3" bind:value={guideOverview} disabled={!isEditable || busy !== null}></textarea>
          </label>

          <div class="sub-editor-box">
            <div class="sub-editor-head">
              <span>Bagian Isi Panduan ({guideSections.length})</span>
              {#if isEditable}
                <button type="button" class="mini-btn" onclick={addGuideSection}>+ Tambah Bagian</button>
              {/if}
            </div>
            {#each guideSections as sec, idx (idx)}
              <div class="section-edit-card">
                <div class="sec-card-top">
                  <strong>Bagian {idx + 1}</strong>
                  {#if isEditable && guideSections.length > 1}
                    <button type="button" class="icon-del" aria-label="Hapus bagian" onclick={() => removeGuideSection(idx)}>
                      &times;
                    </button>
                  {/if}
                </div>
                <label class="field">
                  <span>Judul Bagian</span>
                  <input type="text" bind:value={sec.heading} disabled={!isEditable || busy !== null} />
                </label>
                <label class="field">
                  <span>Pengantar Bagian (Opsional)</span>
                  <input type="text" bind:value={sec.summary} disabled={!isEditable || busy !== null} />
                </label>
                <label class="field">
                  <span>Poin Langkah Praktis (1 baris per poin)</span>
                  <textarea rows="3" bind:value={sec.pointsText} disabled={!isEditable || busy !== null}></textarea>
                </label>
              </div>
            {/each}
          </div>

          <div class="sub-editor-box">
            <div class="sub-editor-head">
              <span>Mitos vs Fakta ({guideMyths.length})</span>
              {#if isEditable}
                <button type="button" class="mini-btn" onclick={addGuideMyth}>+ Tambah</button>
              {/if}
            </div>
            {#each guideMyths as m, idx (idx)}
              <div class="myth-edit-row">
                <input
                  type="text"
                  placeholder="Mitos umum..."
                  bind:value={m.myth}
                  disabled={!isEditable || busy !== null}
                />
                <input
                  type="text"
                  placeholder="Fakta medis..."
                  bind:value={m.fact}
                  disabled={!isEditable || busy !== null}
                />
                {#if isEditable}
                  <button type="button" class="icon-del" aria-label="Hapus mitos" onclick={() => removeGuideMyth(idx)}>
                    &times;
                  </button>
                {/if}
              </div>
            {/each}
          </div>

          <label class="field">
            <span>Referensi Klinis (1 baris per sumber, opsional)</span>
            <textarea rows="2" bind:value={guideRefs} disabled={!isEditable || busy !== null}></textarea>
          </label>
          {#if isEditable}
            <div class="form-foot">
              <span>Tersinkron ke aplikasi Android setelah diterbitkan Admin.</span>
              <button type="submit" class="btn-primary sm" disabled={busy !== null}>
                {busy === 'save-guide' ? 'Menyimpan...' : 'Simpan Panduan'}
              </button>
            </div>
          {/if}
        </form>
      </div>

    <!-- ===================================================== TAB 5: SIMULASI PASIEN -->
    {:else}
      <div class="sim-layout">
        <div class="card-block stack-form">
          <div class="block-head">
            <h3>Simulasi Alur Pasien Langsung</h3>
            <p>Uji perubahan pertanyaan, syarat tampil, dan logika penentuan secara langsung tanpa mengganggu data pasien nyata.</p>
          </div>

          <div class="field">
            <span>1. Pilih Keluhan Utama</span>
            <div class="pill-switcher">
              {#each ['CHEST_EPIGASTRIC', 'DIARRHEA', 'CONSTIPATION', 'ABDOMINAL_PAIN'] as c (c)}
                <button
                  type="button"
                  class="pill-sw"
                  class:active={simCategory === c}
                  onclick={() => resetSimulationFor(c as Exclude<CategoryKey, 'RED_FLAG'>)}
                >
                  {PATHWAY_HUMAN_META[c as CategoryKey].name}
                </button>
              {/each}
            </div>
          </div>

          {#if simCategory === 'ABDOMINAL_PAIN'}
            <div class="field">
              <span>Lokasi Nyeri Perut</span>
              <div class="check-pills">
                {#each Object.entries(PAIN_LOCATION_HUMAN) as [k, meta] (k)}
                  <button
                    type="button"
                    class="pill-sw"
                    class:active={simPainLoc === k}
                    onclick={() => (simPainLoc = k)}
                  >
                    {meta.label}
                  </button>
                {/each}
              </div>
            </div>
          {/if}

          <div class="field">
            <span>2. Tanda Bahaya Darurat (Centang bila ingin menguji kondisi IGD)</span>
            <div class="risk-check-list">
              {#each effectiveKb.symptoms.filter((s) => s.isRedFlag) as rf (rf.code)}
                <label class="risk-check-item danger" class:checked={simRedFlags.includes(rf.code)}>
                  <input
                    type="checkbox"
                    checked={simRedFlags.includes(rf.code)}
                    onchange={() => toggleSimRedFlag(rf.code)}
                  />
                  <div>
                    <strong>{rf.label}</strong>
                  </div>
                </label>
              {/each}
            </div>
          </div>

          <div class="field">
            <span>3. Jawab Pertanyaan Sesuai Alur Aktif</span>
            <div class="sim-q-stack">
              {#each simStepPlan.active as sym (sym.code)}
                {@const opts = sym.options && sym.options.length > 0 ? sym.options : ANSWER_TYPE_PRESETS[resolveAnswerTypeCode(sym)]}
                <div class="sim-q-card">
                  <strong>{sym.questionsByPathway?.[simCategory] ?? sym.question}</strong>
                  <div class="sim-opts">
                    {#each opts as opt (opt.id)}
                      <button
                        type="button"
                        class="sim-opt-btn"
                        class:chosen={simAnswers[sym.code] === opt.cfUser}
                        onclick={() => setSimOption(sym.code, opt.cfUser)}
                      >
                        {opt.label}
                      </button>
                    {/each}
                  </div>
                </div>
              {/each}
            </div>
          </div>

          {#if simStepPlan.skipped.length > 0}
            <div class="skipped-box">
              <strong>Pertanyaan yang otomatis dilewati oleh syarat alur:</strong>
              <span>{simStepPlan.skipped.map((s) => s.label).join(', ')}</span>
            </div>
          {/if}

          <div class="grid-2">
            <label class="field">
              <span>4. Lama Keluhan (hari)</span>
              <input type="number" min="0" max="365" bind:value={simDuration} />
            </label>
            <div class="field">
              <span>Faktor Tambahan</span>
              <div class="check-pills">
                <label class="check-pill" class:on={simVulnerable}>
                  <input type="checkbox" bind:checked={simVulnerable} />
                  <span>Kelompok rentan</span>
                </label>
                <label class="check-pill" class:on={simAlarm}>
                  <input type="checkbox" bind:checked={simAlarm} />
                  <span>Tanda waspada</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <aside class="sim-result-card">
          {#if simOutput}
            <div class="sim-triage" class:t1={simOutput.triageCode === 'T1'} class:t2={simOutput.triageCode === 'T2'} class:t3={simOutput.triageCode === 'T3'}>
              <span class="sim-badge">Hasil Simulasi</span>
              <h3>{simOutput.triageName}</h3>
              <p class="sim-time">{simOutput.triageTimeframe}</p>
              <p>{simOutput.triageRecommendation}</p>
            </div>

            {#if simOutput.hasRedFlag}
              <div class="sim-rf-box">
                <strong>Tanda Bahaya Terdeteksi:</strong>
                <ul>
                  {#each simOutput.redFlagLabels as lbl (lbl)}
                    <li>{lbl}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            <div class="sim-suspected">
              <h4>Peringkat Dugaan Kondisi</h4>
              {#if simOutput.suspected.length === 0}
                <p class="muted-empty">Belum mengarah ke kondisi spesifik berdasarkan jawaban simulasi saat ini.</p>
              {:else}
                {#each simOutput.suspected as s (s.code)}
                  <div class="sus-item">
                    <div class="sus-top">
                      <strong>{s.name}</strong>
                      <span>{s.confidencePercent}%</span>
                    </div>
                    <div class="cf-bar"><div class="cf-fill" style={`width:${s.confidencePercent}%`}></div></div>
                  </div>
                {/each}
              {/if}
            </div>

            <div class="sim-traces">
              <h4>Penjelasan Penalaran ({simOutput.traces.length})</h4>
              {#if simOutput.traces.length === 0}
                <p class="muted-empty">Pilih jawaban gejala di kiri untuk melihat alasan penentuan hasil.</p>
              {:else}
                {#each simOutput.traces as tr (tr.order)}
                  <div class="trace-item">
                    <span class="mini-tag blue">{tr.categoryLabel}</span>
                    <p><strong>JIKA</strong> {tr.conditionSentence} <strong>MAKA</strong> {tr.conclusionSentence}</p>
                    <small>{tr.explanation}</small>
                  </div>
                {/each}
              {/if}
            </div>
          {/if}
        </aside>
      </div>
    {/if}
  {/if}
</section>

{#if ruleModalState.open && effectiveKb && rawDetail}
  <ClinicalRuleModal
    versi={rawDetail.meta.versi}
    kb={effectiveKb}
    rule={ruleModalState.rule}
    defaultSymptomCode={ruleModalState.defaultSym}
    onclose={() => (ruleModalState = { open: false, rule: null, defaultSym: null })}
    onsaved={(updated, isEdit) => {
      ruleModalState = { open: false, rule: null, defaultSym: null };
      rawDetail = updated;
      notice = isEdit ? 'Logika penentuan berhasil diperbarui.' : 'Logika penentuan baru berhasil ditambahkan.';
    }}
    onkbupdated={(updated) => {
      rawDetail = updated;
    }}
  />
{/if}

<style>
  .playground {
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .pg-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .pg-title-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    margin-bottom: 0.25rem;
  }

  .pg-head-copy h2 {
    margin: 0;
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .pg-head-copy p {
    margin: 0;
    font-size: 0.87rem;
    color: var(--screna-text-secondary);
    max-width: 72ch;
    line-height: 1.5;
  }

  .status-pill {
    padding: 0.24rem 0.72rem;
    border-radius: 999px;
    background: var(--t3-latar);
    color: var(--t3-teks);
    font-size: 0.75rem;
    font-weight: 700;
  }

  .status-pill.draft {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .status-pill.validated {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .pg-head-actions {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .alert-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.8rem 1.05rem;
    border-radius: 14px;
    font-size: 0.85rem;
    font-weight: 600;
  }

  .alert-bar.ok {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .alert-bar.bad {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .alert-bar button {
    border: none;
    background: none;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  .revision-box {
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
    border-radius: 16px;
    padding: 0.9rem 1.1rem;
    font-size: 0.85rem;
  }

  .revision-box p {
    margin: 0.25rem 0 0;
  }

  .workflow-strip {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 0.95rem 1.05rem;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.65rem;
    box-shadow: var(--screna-shadow-sm);
  }

  .wf-step {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    padding: 0.62rem 0.72rem;
    border-radius: 14px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
  }

  .wf-step.done {
    background: var(--t3-latar);
    border-color: var(--t3-garis);
  }

  .wf-step.now {
    background: var(--screna-accent-soft);
    border-color: var(--screna-accent-border);
  }

  .wf-dot {
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.75rem;
    font-weight: 800;
    flex-shrink: 0;
  }

  .wf-step strong {
    display: block;
    font-size: 0.8rem;
  }

  .wf-step span:not(.wf-dot) {
    display: block;
    font-size: 0.73rem;
    color: var(--screna-text-secondary);
    line-height: 1.3;
  }

  .reg-summary {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.8rem 1.05rem;
    border-radius: 14px;
    font-size: 0.84rem;
  }

  .reg-summary.ok {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .reg-summary.bad {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .segmented-bar {
    display: flex;
    gap: 0.32rem;
    padding: 0.34rem;
    border-radius: 16px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    overflow-x: auto;
  }

  .seg-btn {
    flex: 1;
    min-width: max-content;
    border: none;
    background: transparent;
    color: var(--screna-text-secondary);
    border-radius: 12px;
    padding: 0.62rem 0.95rem;
    font: 700 0.84rem/1 var(--screna-font);
    cursor: pointer;
    transition: all 0.14s ease;
  }

  .seg-btn.active {
    background: var(--screna-primary);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(14, 165, 233, 0.24);
  }

  .cat-strip {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.6rem;
  }

  .cat-pill-card {
    text-align: left;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    border-radius: 16px;
    padding: 0.78rem 0.88rem;
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
    cursor: pointer;
    transition: all 0.14s ease;
  }

  .cat-pill-card.active {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .cat-pill-card.rf.active {
    border-color: var(--t1-garis);
    background: var(--t1-latar);
  }

  .cat-top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
    font-size: 0.82rem;
  }

  .count-bubble {
    min-width: 24px;
    height: 22px;
    padding: 0 0.42rem;
    border-radius: 999px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    font-size: 0.72rem;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .cat-sub {
    font-size: 0.71rem;
    color: var(--screna-text-secondary);
  }

  .pathway-banner {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 18px;
    padding: 0.95rem 1.15rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
    flex-wrap: wrap;
  }

  .pathway-banner.rf {
    border-color: var(--t1-garis);
  }

  .pathway-banner h3 {
    margin: 0 0 0.18rem;
    font-size: 0.98rem;
    font-weight: 800;
  }

  .pathway-banner p {
    margin: 0;
    font-size: 0.81rem;
    color: var(--screna-text-secondary);
    max-width: 72ch;
  }

  .pathway-banner-btns {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .settings-drawer {
    background: var(--screna-surface);
    border: 1px solid var(--screna-accent-border);
    border-radius: 20px;
    padding: 1.15rem;
    display: grid;
    grid-template-columns: 320px 1fr;
    gap: 1.1rem;
  }

  .drawer-col {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.84rem;
  }

  .chip-edit-row {
    display: grid;
    grid-template-columns: 1fr 82px auto 30px;
    gap: 0.4rem;
    align-items: center;
  }

  .unit-text {
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .drawer-foot {
    grid-column: 1 / -1;
    display: flex;
    justify-content: flex-end;
    padding-top: 0.5rem;
    border-top: 1px solid var(--garis-lembut);
  }

  .alur-layout {
    display: grid;
    grid-template-columns: 300px 1fr;
    gap: 1.1rem;
    align-items: start;
  }

  .steps-card,
  .editor-card,
  .card-block {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.15rem;
    box-shadow: var(--screna-shadow-sm);
  }

  .steps-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem;
    margin-bottom: 0.75rem;
    font-size: 0.88rem;
  }

  .steps-head span {
    font-size: 0.74rem;
    color: var(--screna-text-secondary);
  }

  .steps-list {
    display: flex;
    flex-direction: column;
    gap: 0.48rem;
  }

  .step-item {
    display: flex;
    align-items: stretch;
    gap: 0.3rem;
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    background: var(--screna-surface-2);
    padding: 0.62rem 0.72rem;
  }

  .step-item.selected {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .step-item.rf.selected {
    border-color: var(--t1-garis);
    background: var(--t1-latar);
  }

  .step-select {
    flex: 1;
    border: none;
    background: none;
    text-align: left;
    color: var(--screna-text);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.26rem;
    cursor: pointer;
  }

  .step-meta-top {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .step-num-pill,
  .step-type-pill {
    font-size: 0.68rem;
    font-weight: 700;
    padding: 0.1rem 0.45rem;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
  }

  .step-num-pill.muted {
    opacity: 0.65;
  }

  .step-title {
    font-size: 0.83rem;
    line-height: 1.3;
  }

  .step-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.28rem;
  }

  .order-col {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.2rem;
  }

  .order-col button {
    width: 24px;
    height: 24px;
    border-radius: 8px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    cursor: pointer;
  }

  .order-col button:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .editor-top {
    margin-bottom: 0.9rem;
    padding-bottom: 0.7rem;
    border-bottom: 1px solid var(--garis-lembut);
  }

  .editor-top h3 {
    margin: 0 0 0.18rem;
    font-size: 1.05rem;
    font-weight: 800;
  }

  .editor-top p {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .editor-split {
    display: grid;
    grid-template-columns: 1fr 248px;
    gap: 1.15rem;
    align-items: start;
  }

  .editor-form,
  .stack-form {
    display: flex;
    flex-direction: column;
    gap: 0.88rem;
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.81rem;
    font-weight: 600;
    color: var(--screna-text);
  }

  .toggle-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.6rem;
  }

  .toggle-card {
    display: flex;
    align-items: flex-start;
    gap: 0.52rem;
    padding: 0.68rem 0.78rem;
    border-radius: 14px;
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    cursor: pointer;
  }

  .toggle-card.danger {
    background: var(--t1-latar);
    border-color: var(--t1-garis);
  }

  .toggle-card strong {
    display: block;
    font-size: 0.79rem;
    margin-bottom: 0.08rem;
  }

  .toggle-card span {
    display: block;
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
    line-height: 1.32;
  }

  .check-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .check-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.62rem;
    border-radius: 999px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }

  .check-pill.on {
    border-color: var(--screna-primary);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .sub-panel {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.9rem 0.95rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .sub-panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .sub-panel-head h4 {
    margin: 0 0 0.14rem;
    font-size: 0.88rem;
    font-weight: 800;
  }

  .sub-panel-head p {
    margin: 0;
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .opt-stack {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
  }

  .opt-row {
    display: grid;
    grid-template-columns: 1.1fr 1.2fr 78px 54px 30px;
    gap: 0.4rem;
    align-items: center;
  }

  .pct-input-wrap {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .pct-input-wrap input {
    width: 100%;
    padding: 0.42rem 0.35rem;
  }

  .opt-badge {
    font-size: 0.68rem;
    font-weight: 700;
    text-align: center;
    padding: 0.16rem 0.35rem;
    border-radius: 999px;
    background: var(--screna-surface);
    color: var(--screna-text-secondary);
  }

  .opt-badge.pos {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .self-start {
    align-self: flex-start;
  }

  .linked-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .linked-row {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.62rem 0.78rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
  }

  .linked-row p {
    margin: 0.22rem 0 0;
    font-size: 0.79rem;
    line-height: 1.4;
  }

  /* Pratinjau Mini HP Android */
  .phone-preview-wrap {
    position: sticky;
    top: 86px;
  }

  .phone-frame {
    background: var(--screna-page-bg);
    border: 6px solid #1c1c1e;
    border-radius: 30px;
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    box-shadow: 0 18px 40px rgba(15, 23, 42, 0.16);
  }

  .phone-notch {
    width: 72px;
    height: 6px;
    border-radius: 999px;
    background: #1c1c1e;
    margin: 0 auto;
    opacity: 0.35;
  }

  .phone-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
  }

  .phone-step-pill {
    font-size: 0.64rem;
    font-weight: 700;
    padding: 0.16rem 0.5rem;
    border-radius: 999px;
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .phone-preview-tag {
    font-size: 0.62rem;
    font-weight: 700;
    color: var(--screna-text-secondary);
  }

  .phone-body {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .phone-body h4 {
    margin: 0;
    font-size: 0.88rem;
    font-weight: 800;
    line-height: 1.32;
    color: var(--screna-text);
  }

  .phone-help {
    margin: 0;
    font-size: 0.69rem;
    line-height: 1.38;
    color: var(--screna-text-secondary);
  }

  .phone-hint {
    font-size: 0.67rem;
    font-weight: 700;
    color: var(--screna-primary);
  }

  .phone-options {
    display: flex;
    flex-direction: column;
    gap: 0.38rem;
    margin-top: 0.15rem;
  }

  .phone-opt-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.52rem 0.65rem;
  }

  .phone-opt-card.highlight {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .phone-opt-card strong {
    display: block;
    font-size: 0.74rem;
    color: var(--screna-text);
  }

  .phone-opt-card span {
    display: block;
    font-size: 0.64rem;
    color: var(--screna-text-secondary);
    line-height: 1.25;
  }

  .phone-cta {
    margin-top: 0.25rem;
    text-align: center;
    padding: 0.54rem;
    border-radius: 999px;
    background: var(--screna-primary);
    color: #ffffff;
    font-size: 0.74rem;
    font-weight: 700;
  }

  /* Tab Hasil, Logika, Edukasi, Simulasi */
  .hasil-grid {
    display: grid;
    grid-template-columns: 1fr 1.2fr;
    gap: 1.1rem;
    align-items: start;
  }

  .block-head {
    margin-bottom: 0.85rem;
  }

  .block-head h3 {
    margin: 0 0 0.16rem;
    font-size: 1.04rem;
    font-weight: 800;
  }

  .block-head p {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
  }

  .pill-switcher {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    margin-bottom: 0.9rem;
  }

  .pill-sw {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    color: var(--screna-text-secondary);
    border-radius: 999px;
    padding: 0.38rem 0.78rem;
    font: 600 0.78rem var(--screna-font);
    cursor: pointer;
  }

  .pill-sw.active {
    background: var(--screna-primary);
    border-color: transparent;
    color: #ffffff;
  }

  .inline-note {
    margin: 0;
    padding: 0.65rem 0.85rem;
    border-radius: 12px;
    background: var(--t1-latar);
    color: var(--t1-teks);
    font-size: 0.79rem;
  }

  .logic-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 0.9rem;
  }

  .logic-toolbar .pill-switcher {
    margin-bottom: 0;
  }

  .logic-toolbar-right {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
  }

  .logic-toolbar-right input {
    min-width: 220px;
    border-radius: 999px;
    padding: 0.44rem 0.85rem;
  }

  .logic-cards {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .logic-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.58rem;
  }

  .logic-card.rf {
    border-color: var(--t1-garis);
  }

  .logic-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .logic-badges,
  .logic-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .prio-label {
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
    font-weight: 600;
  }

  .sentence-box {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.68rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
  }

  .sentence-line {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    font-size: 0.85rem;
    line-height: 1.4;
  }

  .kw-if,
  .kw-then {
    flex-shrink: 0;
    min-width: 50px;
    text-align: center;
    font-size: 0.69rem;
    font-weight: 800;
    padding: 0.16rem 0.42rem;
    border-radius: 7px;
  }

  .kw-if {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .kw-then {
    background: var(--t3-latar);
    color: var(--t3-teks);
  }

  .cf-bar-wrap {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.76rem;
    color: var(--screna-text-secondary);
  }

  .cf-bar {
    flex: 1;
    height: 7px;
    border-radius: 999px;
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    overflow: hidden;
  }

  .cf-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--screna-primary);
  }

  .logic-expl {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
    line-height: 1.42;
  }

  .edu-layout {
    display: grid;
    grid-template-columns: 290px 1fr;
    gap: 1.1rem;
    align-items: start;
  }

  .guide-min {
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
  }

  .sim-layout {
    display: grid;
    grid-template-columns: 1.25fr 0.9fr;
    gap: 1.1rem;
    align-items: start;
  }

  .risk-check-list {
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
  }

  .risk-check-item {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.6rem 0.72rem;
    border-radius: 12px;
    border: 1px solid var(--screna-border);
    background: var(--screna-surface-2);
    cursor: pointer;
  }

  .risk-check-item.checked {
    border-color: var(--screna-primary);
    background: var(--screna-accent-soft);
  }

  .risk-check-item.danger.checked {
    border-color: var(--t1-garis);
    background: var(--t1-latar);
  }

  .risk-check-item strong {
    display: block;
    font-size: 0.8rem;
  }

  .risk-check-item span {
    display: block;
    font-size: 0.72rem;
    color: var(--screna-text-secondary);
  }

  .sim-q-stack {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .sim-q-card {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.75rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .sim-q-card strong {
    font-size: 0.83rem;
    line-height: 1.38;
  }

  .sim-opts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
  }

  .sim-opt-btn {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    border-radius: 999px;
    padding: 0.34rem 0.72rem;
    font: 600 0.75rem var(--screna-font);
    cursor: pointer;
  }

  .sim-opt-btn.chosen {
    border-color: var(--screna-primary);
    background: var(--screna-primary);
    color: #ffffff;
  }

  .skipped-box {
    padding: 0.7rem 0.85rem;
    border-radius: 12px;
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
    font-size: 0.78rem;
    display: flex;
    flex-direction: column;
    gap: 0.18rem;
  }

  .sim-result-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 20px;
    padding: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
    position: sticky;
    top: 86px;
    box-shadow: var(--screna-shadow-sm);
  }

  .sim-triage {
    border-radius: 16px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .sim-triage.t1 {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
  }

  .sim-triage.t2 {
    background: var(--t2-latar);
    border: 1px solid var(--t2-garis);
    color: var(--t2-teks);
  }

  .sim-triage.t3 {
    background: var(--t3-latar);
    border: 1px solid var(--t3-garis);
    color: var(--t3-teks);
  }

  .sim-badge {
    font-size: 0.69rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .sim-triage h3 {
    margin: 0;
    font-size: 1.18rem;
    font-weight: 800;
  }

  .sim-time {
    margin: 0;
    font-size: 0.78rem;
    font-weight: 700;
  }

  .sim-triage p:last-child {
    margin: 0.2rem 0 0;
    font-size: 0.82rem;
    line-height: 1.42;
  }

  .sim-rf-box {
    background: var(--t1-latar);
    border: 1px solid var(--t1-garis);
    color: var(--t1-teks);
    border-radius: 12px;
    padding: 0.72rem 0.9rem;
    font-size: 0.8rem;
  }

  .sim-rf-box ul {
    margin: 0.3rem 0 0;
    padding-left: 1.15rem;
  }

  .sim-suspected h4,
  .sim-traces h4 {
    margin: 0 0 0.5rem;
    font-size: 0.86rem;
    font-weight: 800;
  }

  .sus-item {
    margin-bottom: 0.55rem;
  }

  .sus-top {
    display: flex;
    justify-content: space-between;
    font-size: 0.82rem;
    margin-bottom: 0.24rem;
  }

  .trace-item {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 12px;
    padding: 0.62rem 0.78rem;
    margin-bottom: 0.45rem;
  }

  .trace-item p {
    margin: 0.24rem 0 0.16rem;
    font-size: 0.79rem;
    line-height: 1.38;
  }

  .trace-item small {
    color: var(--screna-text-secondary);
    font-size: 0.73rem;
  }

  /* Badges & Buttons */
  .mini-tag {
    display: inline-flex;
    align-items: center;
    padding: 0.12rem 0.48rem;
    border-radius: 999px;
    font-size: 0.68rem;
    font-weight: 700;
  }

  .mini-tag.red {
    background: var(--t1-latar);
    color: var(--t1-teks);
  }

  .mini-tag.amber {
    background: var(--t2-latar);
    color: var(--t2-teks);
  }

  .mini-tag.blue {
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .mini-tag.neutral {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    color: var(--screna-text-secondary);
  }

  .muted-empty {
    margin: 0;
    font-size: 0.8rem;
    color: var(--screna-text-secondary);
    line-height: 1.45;
  }

  .form-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 0.65rem;
    border-top: 1px solid var(--garis-lembut);
    font-size: 0.78rem;
    color: var(--screna-text-secondary);
  }

  .btn-outline,
  .btn-soft,
  .btn-primary {
    min-height: 38px;
    padding: 0.48rem 1rem;
    border-radius: 999px;
    font: 700 0.82rem/1 var(--screna-font);
    cursor: pointer;
  }

  .btn-outline {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
  }

  .btn-soft {
    border: 1px solid var(--screna-accent-border);
    background: var(--screna-accent-bg);
    color: var(--nila-gelap);
  }

  .btn-primary {
    border: none;
    background: var(--screna-primary);
    color: #ffffff;
  }

  .btn-outline.sm,
  .btn-primary.sm {
    min-height: 32px;
    padding: 0.34rem 0.8rem;
    font-size: 0.76rem;
  }

  .mini-btn {
    border: 1px solid var(--screna-border);
    background: var(--screna-surface);
    color: var(--screna-text);
    border-radius: 999px;
    padding: 0.3rem 0.72rem;
    font: 700 0.74rem var(--screna-font);
    cursor: pointer;
    flex-shrink: 0;
  }

  .del-pill {
    border: none;
    background: var(--t1-latar);
    color: var(--t1-teks);
    border-radius: 999px;
    padding: 0.3rem 0.72rem;
    font: 700 0.74rem var(--screna-font);
    cursor: pointer;
  }

  .icon-del {
    border: none;
    background: var(--t1-latar);
    color: var(--t1-teks);
    border-radius: 8px;
    width: 28px;
    height: 28px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }

  .btn-outline:disabled,
  .btn-soft:disabled,
  .btn-primary:disabled,
  .icon-del:disabled,
  .del-pill:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  @media (max-width: 1220px) {
    .editor-split {
      grid-template-columns: 1fr;
    }
    .phone-preview-wrap {
      position: static;
      max-width: 320px;
    }
  }

  @media (max-width: 1080px) {
    .workflow-strip,
    .cat-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .alur-layout,
    .hasil-grid,
    .edu-layout,
    .sim-layout,
    .settings-drawer {
      grid-template-columns: 1fr;
    }
    .sim-result-card {
      position: static;
    }
  }

  @media (max-width: 680px) {
    .workflow-strip,
    .cat-strip,
    .grid-2,
    .toggle-grid {
      grid-template-columns: 1fr;
    }
    .opt-row {
      grid-template-columns: 1fr 1fr;
    }
  }

  .sub-editor-box {
    background: var(--screna-surface-2);
    border: 1px solid var(--screna-border);
    border-radius: 16px;
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .sub-editor-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--screna-text);
  }

  .section-edit-card {
    background: var(--screna-surface);
    border: 1px solid var(--screna-border);
    border-radius: 14px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .sec-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.8rem;
  }

  .myth-edit-row {
    display: grid;
    grid-template-columns: 1fr 1.2fr auto;
    gap: 0.5rem;
    align-items: center;
  }

  @media (max-width: 680px) {
    .myth-edit-row {
      grid-template-columns: 1fr;
    }
  }
</style>
