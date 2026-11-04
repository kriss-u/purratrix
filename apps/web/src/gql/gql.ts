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
    "\n  query EditorBlock($id: ID!) {\n    viewer {\n      email\n    }\n    blockDraft(blockId: $id) {\n      blockId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.EditorBlockDocument,
    "\n  query AdminBlocks {\n    viewer {\n      email\n    }\n    blocks {\n      id\n      slug\n      title\n      state\n      isPublished\n      inUse\n    }\n  }\n": typeof types.AdminBlocksDocument,
    "\n  query EditorBucket($id: ID!) {\n    viewer {\n      email\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.EditorBucketDocument,
    "\n  query AdminBuckets {\n    viewer {\n      email\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n": typeof types.AdminBucketsDocument,
    "\n  query AdminDeadlines {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n": typeof types.AdminDeadlinesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n    programs {\n      id\n      name\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": typeof types.AdminRoadmapsDocument,
    "\n  query AdminPrograms {\n    viewer {\n      email\n    }\n    programs {\n      id\n      slug\n      name\n      state\n      inUse\n    }\n  }\n": typeof types.AdminProgramsDocument,
    "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.EditorDraftDocument,
    "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PreviewDraftDocument,
    "\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n": typeof types.HomeRoadmapsDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PublicRoadmapDocument,
    "\n  mutation CreateBlock($title: String!) {\n    createBlock(title: $title) {\n      id\n    }\n  }\n": typeof types.CreateBlockDocument,
    "\n  mutation RenameBlock($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n": typeof types.RenameBlockDocument,
    "\n  mutation ArchiveBlock($blockId: ID!) {\n    archiveBlock(blockId: $blockId)\n  }\n": typeof types.ArchiveBlockDocument,
    "\n  mutation RestoreBlock($blockId: ID!) {\n    restoreBlock(blockId: $blockId)\n  }\n": typeof types.RestoreBlockDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": typeof types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: ID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": typeof types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: ID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": typeof types.RestoreBucketDocument,
    "\n  mutation CloneRoadmap($roadmapId: ID!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": typeof types.CloneRoadmapDocument,
    "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n": typeof types.SignInDocument,
    "\n  mutation CreateRoadmap($title: String!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": typeof types.CreateRoadmapDocument,
    "\n  mutation SaveProgram($id: ID, $name: String!) {\n    saveProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": typeof types.SaveProgramDocument,
    "\n  mutation CloneProgram($id: ID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": typeof types.CloneProgramDocument,
    "\n  mutation ArchiveProgram($id: ID!) {\n    archiveProgram(id: $id)\n  }\n": typeof types.ArchiveProgramDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  mutation SaveDegreeLevel($key: String!, $name: String!) {\n    saveDegreeLevel(key: $key, name: $name) {\n      key\n    }\n  }\n": typeof types.SaveDegreeLevelDocument,
    "\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n": typeof types.ArchiveDegreeLevelDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n": typeof types.SaveDeadlineTypeDocument,
    "\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n": typeof types.CopyDeadlineRulesDocument,
    "\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n": typeof types.ArchiveDeadlineTypeDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: ID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: ID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: ID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": typeof types.SetDeadlinesLockedDocument,
    "\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": typeof types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": typeof types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishRoadmapDocument,
    "\n  mutation SaveBlockDraft($blockId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBlockDraft(blockId: $blockId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": typeof types.SaveBlockDraftDocument,
    "\n  mutation RenameBlockFromEditor($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n": typeof types.RenameBlockFromEditorDocument,
    "\n  mutation PublishBlock($blockId: ID!) {\n    publishBlock(blockId: $blockId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishBlockDocument,
    "\n  mutation SaveBucketDraft($bucketId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": typeof types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: ID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishBucketDocument,
};
const documents: Documents = {
    "\n  query EditorBlock($id: ID!) {\n    viewer {\n      email\n    }\n    blockDraft(blockId: $id) {\n      blockId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.EditorBlockDocument,
    "\n  query AdminBlocks {\n    viewer {\n      email\n    }\n    blocks {\n      id\n      slug\n      title\n      state\n      isPublished\n      inUse\n    }\n  }\n": types.AdminBlocksDocument,
    "\n  query EditorBucket($id: ID!) {\n    viewer {\n      email\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.EditorBucketDocument,
    "\n  query AdminBuckets {\n    viewer {\n      email\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n": types.AdminBucketsDocument,
    "\n  query AdminDeadlines {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n": types.AdminDeadlinesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n    programs {\n      id\n      name\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n": types.AdminRoadmapsDocument,
    "\n  query AdminPrograms {\n    viewer {\n      email\n    }\n    programs {\n      id\n      slug\n      name\n      state\n      inUse\n    }\n  }\n": types.AdminProgramsDocument,
    "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.EditorDraftDocument,
    "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PreviewDraftDocument,
    "\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n": types.HomeRoadmapsDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PublicRoadmapDocument,
    "\n  mutation CreateBlock($title: String!) {\n    createBlock(title: $title) {\n      id\n    }\n  }\n": types.CreateBlockDocument,
    "\n  mutation RenameBlock($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n": types.RenameBlockDocument,
    "\n  mutation ArchiveBlock($blockId: ID!) {\n    archiveBlock(blockId: $blockId)\n  }\n": types.ArchiveBlockDocument,
    "\n  mutation RestoreBlock($blockId: ID!) {\n    restoreBlock(blockId: $blockId)\n  }\n": types.RestoreBlockDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: ID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: ID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": types.RestoreBucketDocument,
    "\n  mutation CloneRoadmap($roadmapId: ID!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": types.CloneRoadmapDocument,
    "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n": types.SignInDocument,
    "\n  mutation CreateRoadmap($title: String!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n": types.CreateRoadmapDocument,
    "\n  mutation SaveProgram($id: ID, $name: String!) {\n    saveProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": types.SaveProgramDocument,
    "\n  mutation CloneProgram($id: ID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n": types.CloneProgramDocument,
    "\n  mutation ArchiveProgram($id: ID!) {\n    archiveProgram(id: $id)\n  }\n": types.ArchiveProgramDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  mutation SaveDegreeLevel($key: String!, $name: String!) {\n    saveDegreeLevel(key: $key, name: $name) {\n      key\n    }\n  }\n": types.SaveDegreeLevelDocument,
    "\n  mutation ArchiveDegreeLevel($key: String!) {\n    archiveDegreeLevel(key: $key) {\n      key\n    }\n  }\n": types.ArchiveDegreeLevelDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {\n    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {\n      key\n    }\n  }\n": types.SaveDeadlineTypeDocument,
    "\n  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {\n    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {\n      key\n    }\n  }\n": types.CopyDeadlineRulesDocument,
    "\n  mutation ArchiveDeadlineType($key: String!) {\n    archiveDeadlineType(key: $key) {\n      key\n    }\n  }\n": types.ArchiveDeadlineTypeDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: ID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: ID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: ID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n": types.SetDeadlinesLockedDocument,
    "\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishRoadmapDocument,
    "\n  mutation SaveBlockDraft($blockId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBlockDraft(blockId: $blockId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": types.SaveBlockDraftDocument,
    "\n  mutation RenameBlockFromEditor($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n": types.RenameBlockFromEditorDocument,
    "\n  mutation PublishBlock($blockId: ID!) {\n    publishBlock(blockId: $blockId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishBlockDocument,
    "\n  mutation SaveBucketDraft($bucketId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: ID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishBucketDocument,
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
export function graphql(source: "\n  query EditorBlock($id: ID!) {\n    viewer {\n      email\n    }\n    blockDraft(blockId: $id) {\n      blockId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query EditorBlock($id: ID!) {\n    viewer {\n      email\n    }\n    blockDraft(blockId: $id) {\n      blockId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminBlocks {\n    viewer {\n      email\n    }\n    blocks {\n      id\n      slug\n      title\n      state\n      isPublished\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminBlocks {\n    viewer {\n      email\n    }\n    blocks {\n      id\n      slug\n      title\n      state\n      isPublished\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorBucket($id: ID!) {\n    viewer {\n      email\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query EditorBucket($id: ID!) {\n    viewer {\n      email\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminBuckets {\n    viewer {\n      email\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminBuckets {\n    viewer {\n      email\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminDeadlines {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminDeadlines {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      rules\n      state\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n    programs {\n      id\n      name\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"): (typeof documents)["\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    degreeLevels {\n      key\n      name\n      state\n    }\n    programs {\n      id\n      name\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      programId\n      program\n      degreeLevel\n      degree\n      term\n      isPublished\n      needsReview\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminPrograms {\n    viewer {\n      email\n    }\n    programs {\n      id\n      slug\n      name\n      state\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminPrograms {\n    viewer {\n      email\n    }\n    programs {\n      id\n      slug\n      name\n      state\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      degreeLevel\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    publishedBlocks {\n      id\n      title\n      doc\n      entryNodeId\n      exitNodeId\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n"): (typeof documents)["\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateBlock($title: String!) {\n    createBlock(title: $title) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateBlock($title: String!) {\n    createBlock(title: $title) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBlock($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBlock($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveBlock($blockId: ID!) {\n    archiveBlock(blockId: $blockId)\n  }\n"): (typeof documents)["\n  mutation ArchiveBlock($blockId: ID!) {\n    archiveBlock(blockId: $blockId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RestoreBlock($blockId: ID!) {\n    restoreBlock(blockId: $blockId)\n  }\n"): (typeof documents)["\n  mutation RestoreBlock($blockId: ID!) {\n    restoreBlock(blockId: $blockId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBucket($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBucket($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveBucket($bucketId: ID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n"): (typeof documents)["\n  mutation ArchiveBucket($bucketId: ID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RestoreBucket($bucketId: ID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n"): (typeof documents)["\n  mutation RestoreBucket($bucketId: ID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneRoadmap($roadmapId: ID!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneRoadmap($roadmapId: ID!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    cloneRoadmap(roadmapId: $roadmapId, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n"): (typeof documents)["\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateRoadmap($title: String!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateRoadmap($title: String!, $programId: ID!, $degreeLevel: String!, $season: String!, $year: Int!) {\n    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveProgram($id: ID, $name: String!) {\n    saveProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SaveProgram($id: ID, $name: String!) {\n    saveProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneProgram($id: ID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneProgram($id: ID!, $name: String!) {\n    cloneProgram(id: $id, name: $name) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveProgram($id: ID!) {\n    archiveProgram(id: $id)\n  }\n"): (typeof documents)["\n  mutation ArchiveProgram($id: ID!) {\n    archiveProgram(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignOut {\n    signOut\n  }\n"): (typeof documents)["\n  mutation SignOut {\n    signOut\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDegreeLevel($key: String!, $name: String!) {\n    saveDegreeLevel(key: $key, name: $name) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDegreeLevel($key: String!, $name: String!) {\n    saveDegreeLevel(key: $key, name: $name) {\n      key\n    }\n  }\n"];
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
export function graphql(source: "\n  mutation SetRoadmapTerm($roadmapId: ID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapTerm($roadmapId: ID!, $season: String!, $year: Int!, $degreeLevel: String!) {\n    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetTermDate($roadmapId: ID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetTermDate($roadmapId: ID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetDeadlinesLocked($roadmapId: ID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"): (typeof documents)["\n  mutation SetDeadlinesLocked($roadmapId: ID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      degreeLevel\n      term\n      termDates\n      locked\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n"): (typeof documents)["\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveBlockDraft($blockId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBlockDraft(blockId: $blockId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"): (typeof documents)["\n  mutation SaveBlockDraft($blockId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBlockDraft(blockId: $blockId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBlockFromEditor($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBlockFromEditor($blockId: ID!, $title: String!) {\n    renameBlock(blockId: $blockId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation PublishBlock($blockId: ID!) {\n    publishBlock(blockId: $blockId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation PublishBlock($blockId: ID!) {\n    publishBlock(blockId: $blockId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveBucketDraft($bucketId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"): (typeof documents)["\n  mutation SaveBucketDraft($bucketId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RenameBucketFromEditor($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"): (typeof documents)["\n  mutation RenameBucketFromEditor($bucketId: ID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation PublishBucket($bucketId: ID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation PublishBucket($bucketId: ID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;