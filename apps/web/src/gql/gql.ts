/* eslint-disable */
import * as types from './graphql';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  query AdminAttributes {\n    viewer {\n      email\n      permissions\n    }\n    adminAttributes {\n      id\n      key\n      name\n      question\n      noun\n      kind\n      min\n      max\n      placeholder\n      source\n      idpClaim\n      state\n      options {\n        key\n        label\n        statement\n        idpValue\n      }\n    }\n  }\n": typeof types.AdminAttributesDocument,
    "\n  query EditorBucket($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": typeof types.EditorBucketDocument,
    "\n  query AdminBuckets {\n    viewer {\n      email\n      permissions\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n": typeof types.AdminBucketsDocument,
    "\n  query AdminDeadlines {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n": typeof types.AdminDeadlinesDocument,
    "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n": typeof types.AdminNodeTypesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      name\n      abbreviation\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": typeof types.AdminRoadmapsDocument,
    "\n  query AdminProgramDetail {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      state\n      inUse\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": typeof types.AdminProgramDetailDocument,
    "\n  query AdminPrograms {\n    viewer {\n      email\n      permissions\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      college\n      comingSoon\n      state\n      inUse\n      publishedLevels\n      comingSoonLevels\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n  }\n": typeof types.AdminProgramsDocument,
    "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": typeof types.EditorDraftDocument,
    "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": typeof types.PreviewDraftDocument,
    "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n": typeof types.AdminUsersDocument,
    "\n  query HomePrograms {\n    programCards {\n      id\n      name\n      abbreviation\n      college\n      status\n      levels {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n": typeof types.HomeProgramsDocument,
    "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n    }\n  }\n": typeof types.ProfileDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n      personal {\n        hideInapplicable\n        progress\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PublicRoadmapDocument,
    "\n  mutation AccountSignOut {\n    signOut\n  }\n": typeof types.AccountSignOutDocument,
    "\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n": typeof types.AdminShellViewerDocument,
    "\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n": typeof types.SaveAttributeDocument,
    "\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n": typeof types.SetAttributeArchivedDocument,
    "\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n": typeof types.ReorderAttributesDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": typeof types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": typeof types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": typeof types.RestoreBucketDocument,
    "\n  mutation CloneRoadmap($roadmapId: PublicID!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": typeof types.CloneRoadmapDocument,
    "\n  mutation CreateRoadmap($title: String!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": typeof types.CreateRoadmapDocument,
    "\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n": typeof types.SaveNodeTypeDocument,
    "\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": typeof types.SaveAnswersDocument,
    "\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": typeof types.FollowRoadmapDocument,
    "\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": typeof types.SetHideInapplicableDocument,
    "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n    }\n  }\n": typeof types.SetStepStatusDocument,
    "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": typeof types.SaveProfileAnswersDocument,
    "\n  mutation SaveProgram($id: PublicID, $name: String!, $abbreviation: String) {\n    saveProgram(id: $id, name: $name, abbreviation: $abbreviation) {\n      id\n    }\n  }\n": typeof types.SaveProgramDocument,
    "\n  mutation SetProgramListing($id: PublicID!, $college: String, $comingSoon: Boolean!, $levels: [String!]!) {\n    setProgramListing(id: $id, college: $college, comingSoon: $comingSoon, levels: $levels) {\n      id\n    }\n  }\n": typeof types.SetProgramListingDocument,
    "\n  mutation CloneProgram($id: PublicID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": typeof types.CloneProgramDocument,
    "\n  mutation ArchiveProgram($id: PublicID!) {\n    archiveProgram(id: $id)\n  }\n": typeof types.ArchiveProgramDocument,
    "\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n": typeof types.UnpublishRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n    }\n  }\n": typeof types.SiteHeaderViewerDocument,
    "\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n": typeof types.UpdateUserAccessDocument,
    "\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n": typeof types.SetMemberValuesDocument,
    "\n  mutation SaveDegreeLevel($key: String!, $name: String!, $abbreviation: String) {\n    saveDegreeLevel(key: $key, name: $name, abbreviation: $abbreviation) {\n      key\n    }\n  }\n": typeof types.SaveDegreeLevelDocument,
    "\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n": typeof types.ArchiveDegreeLevelDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n": typeof types.SaveDeadlineTypeDocument,
    "\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n": typeof types.CopyDeadlineRulesDocument,
    "\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n": typeof types.ArchiveDeadlineTypeDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetDeadlinesLockedDocument,
    "\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": typeof types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": typeof types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishRoadmapDocument,
    "\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": typeof types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishBucketDocument,
    "\n  fragment AttributeFields on Attribute {\n    key\n    name\n    question\n    noun\n    kind\n    min\n    max\n    placeholder\n    source\n    options {\n      key\n      label\n      statement\n    }\n  }\n": typeof types.AttributeFieldsFragmentDoc,
    "\n  query AccessViewer {\n    viewer {\n      permissions\n    }\n  }\n": typeof types.AccessViewerDocument,
};
const documents: Documents = {
    "\n  query AdminAttributes {\n    viewer {\n      email\n      permissions\n    }\n    adminAttributes {\n      id\n      key\n      name\n      question\n      noun\n      kind\n      min\n      max\n      placeholder\n      source\n      idpClaim\n      state\n      options {\n        key\n        label\n        statement\n        idpValue\n      }\n    }\n  }\n": types.AdminAttributesDocument,
    "\n  query EditorBucket($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.EditorBucketDocument,
    "\n  query AdminBuckets {\n    viewer {\n      email\n      permissions\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n": types.AdminBucketsDocument,
    "\n  query AdminDeadlines {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n": types.AdminDeadlinesDocument,
    "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n": types.AdminNodeTypesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      name\n      abbreviation\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": types.AdminRoadmapsDocument,
    "\n  query AdminProgramDetail {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      state\n      inUse\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": types.AdminProgramDetailDocument,
    "\n  query AdminPrograms {\n    viewer {\n      email\n      permissions\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      college\n      comingSoon\n      state\n      inUse\n      publishedLevels\n      comingSoonLevels\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n  }\n": types.AdminProgramsDocument,
    "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.EditorDraftDocument,
    "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.PreviewDraftDocument,
    "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n": types.AdminUsersDocument,
    "\n  query HomePrograms {\n    programCards {\n      id\n      name\n      abbreviation\n      college\n      status\n      levels {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n": types.HomeProgramsDocument,
    "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n    }\n  }\n": types.ProfileDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n      personal {\n        hideInapplicable\n        progress\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PublicRoadmapDocument,
    "\n  mutation AccountSignOut {\n    signOut\n  }\n": types.AccountSignOutDocument,
    "\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n": types.AdminShellViewerDocument,
    "\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n": types.SaveAttributeDocument,
    "\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n": types.SetAttributeArchivedDocument,
    "\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n": types.ReorderAttributesDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": types.RestoreBucketDocument,
    "\n  mutation CloneRoadmap($roadmapId: PublicID!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": types.CloneRoadmapDocument,
    "\n  mutation CreateRoadmap($title: String!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": types.CreateRoadmapDocument,
    "\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n": types.SaveNodeTypeDocument,
    "\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": types.SaveAnswersDocument,
    "\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": types.FollowRoadmapDocument,
    "\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": types.SetHideInapplicableDocument,
    "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n    }\n  }\n": types.SetStepStatusDocument,
    "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": types.SaveProfileAnswersDocument,
    "\n  mutation SaveProgram($id: PublicID, $name: String!, $abbreviation: String) {\n    saveProgram(id: $id, name: $name, abbreviation: $abbreviation) {\n      id\n    }\n  }\n": types.SaveProgramDocument,
    "\n  mutation SetProgramListing($id: PublicID!, $college: String, $comingSoon: Boolean!, $levels: [String!]!) {\n    setProgramListing(id: $id, college: $college, comingSoon: $comingSoon, levels: $levels) {\n      id\n    }\n  }\n": types.SetProgramListingDocument,
    "\n  mutation CloneProgram($id: PublicID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": types.CloneProgramDocument,
    "\n  mutation ArchiveProgram($id: PublicID!) {\n    archiveProgram(id: $id)\n  }\n": types.ArchiveProgramDocument,
    "\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n": types.UnpublishRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n    }\n  }\n": types.SiteHeaderViewerDocument,
    "\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n": types.UpdateUserAccessDocument,
    "\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n": types.SetMemberValuesDocument,
    "\n  mutation SaveDegreeLevel($key: String!, $name: String!, $abbreviation: String) {\n    saveDegreeLevel(key: $key, name: $name, abbreviation: $abbreviation) {\n      key\n    }\n  }\n": types.SaveDegreeLevelDocument,
    "\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n": types.ArchiveDegreeLevelDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n": types.SaveDeadlineTypeDocument,
    "\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n": types.CopyDeadlineRulesDocument,
    "\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n": types.ArchiveDeadlineTypeDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetDeadlinesLockedDocument,
    "\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishRoadmapDocument,
    "\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishBucketDocument,
    "\n  fragment AttributeFields on Attribute {\n    key\n    name\n    question\n    noun\n    kind\n    min\n    max\n    placeholder\n    source\n    options {\n      key\n      label\n      statement\n    }\n  }\n": types.AttributeFieldsFragmentDoc,
    "\n  query AccessViewer {\n    viewer {\n      permissions\n    }\n  }\n": types.AccessViewerDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminAttributes {\n    viewer {\n      email\n      permissions\n    }\n    adminAttributes {\n      id\n      key\n      name\n      question\n      noun\n      kind\n      min\n      max\n      placeholder\n      source\n      idpClaim\n      state\n      options {\n        key\n        label\n        statement\n        idpValue\n      }\n    }\n  }\n"): (typeof documents)["\n  query AdminAttributes {\n    viewer {\n      email\n      permissions\n    }\n    adminAttributes {\n      id\n      key\n      name\n      question\n      noun\n      kind\n      min\n      max\n      placeholder\n      source\n      idpClaim\n      state\n      options {\n        key\n        label\n        statement\n        idpValue\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorBucket($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query EditorBucket($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminBuckets {\n    viewer {\n      email\n      permissions\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminBuckets {\n    viewer {\n      email\n      permissions\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminDeadlines {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminDeadlines {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      name\n      abbreviation\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"): (typeof documents)["\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      name\n      abbreviation\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminProgramDetail {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      state\n      inUse\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"): (typeof documents)["\n  query AdminProgramDetail {\n    viewer {\n      email\n      permissions\n    }\n    degreeLevels {\n      key\n      name\n      abbreviation\n      state\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      state\n      inUse\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminPrograms {\n    viewer {\n      email\n      permissions\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      college\n      comingSoon\n      state\n      inUse\n      publishedLevels\n      comingSoonLevels\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n  }\n"): (typeof documents)["\n  query AdminPrograms {\n    viewer {\n      email\n      permissions\n    }\n    programs {\n      id\n      slug\n      name\n      abbreviation\n      college\n      comingSoon\n      state\n      inUse\n      publishedLevels\n      comingSoonLevels\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n"): (typeof documents)["\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomePrograms {\n    programCards {\n      id\n      name\n      abbreviation\n      college\n      status\n      levels {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n"): (typeof documents)["\n  query HomePrograms {\n    programCards {\n      id\n      name\n      abbreviation\n      college\n      status\n      levels {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n    }\n  }\n"): (typeof documents)["\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n      personal {\n        hideInapplicable\n        progress\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n      personal {\n        hideInapplicable\n        progress\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation AccountSignOut {\n    signOut\n  }\n"): (typeof documents)["\n  mutation AccountSignOut {\n    signOut\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n"): (typeof documents)["\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n"): (typeof documents)["\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n"): (typeof documents)["\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n"): (typeof documents)["\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n"): (typeof documents)["\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneRoadmap($roadmapId: PublicID!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneRoadmap($roadmapId: PublicID!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateRoadmap($title: String!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateRoadmap($title: String!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"): (typeof documents)["\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n"): (typeof documents)["\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n"): (typeof documents)["\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n    }\n  }\n"): (typeof documents)["\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"): (typeof documents)["\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveProgram($id: PublicID, $name: String!, $abbreviation: String) {\n    saveProgram(id: $id, name: $name, abbreviation: $abbreviation) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SaveProgram($id: PublicID, $name: String!, $abbreviation: String) {\n    saveProgram(id: $id, name: $name, abbreviation: $abbreviation) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetProgramListing($id: PublicID!, $college: String, $comingSoon: Boolean!, $levels: [String!]!) {\n    setProgramListing(id: $id, college: $college, comingSoon: $comingSoon, levels: $levels) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SetProgramListing($id: PublicID!, $college: String, $comingSoon: Boolean!, $levels: [String!]!) {\n    setProgramListing(id: $id, college: $college, comingSoon: $comingSoon, levels: $levels) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneProgram($id: PublicID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneProgram($id: PublicID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveProgram($id: PublicID!) {\n    archiveProgram(id: $id)\n  }\n"): (typeof documents)["\n  mutation ArchiveProgram($id: PublicID!) {\n    archiveProgram(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n"): (typeof documents)["\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignOut {\n    signOut\n  }\n"): (typeof documents)["\n  mutation SignOut {\n    signOut\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n    }\n  }\n"): (typeof documents)["\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n"): (typeof documents)["\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n"): (typeof documents)["\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDegreeLevel($key: String!, $name: String!, $abbreviation: String) {\n    saveDegreeLevel(key: $key, name: $name, abbreviation: $abbreviation) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDegreeLevel($key: String!, $name: String!, $abbreviation: String) {\n    saveDegreeLevel(key: $key, name: $name, abbreviation: $abbreviation) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n"): (typeof documents)["\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"): (typeof documents)["\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment AttributeFields on Attribute {\n    key\n    name\n    question\n    noun\n    kind\n    min\n    max\n    placeholder\n    source\n    options {\n      key\n      label\n      statement\n    }\n  }\n"): (typeof documents)["\n  fragment AttributeFields on Attribute {\n    key\n    name\n    question\n    noun\n    kind\n    min\n    max\n    placeholder\n    source\n    options {\n      key\n      label\n      statement\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AccessViewer {\n    viewer {\n      permissions\n    }\n  }\n"): (typeof documents)["\n  query AccessViewer {\n    viewer {\n      permissions\n    }\n  }\n"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;