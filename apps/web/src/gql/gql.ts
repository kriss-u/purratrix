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
    "\n  query AdminCategoryDetail {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      name\n      abbreviation\n      description\n      state\n      depth\n      path\n      schedule {\n        name\n        inherited\n        from\n      }\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      access\n    }\n  }\n": typeof types.AdminCategoryDetailDocument,
    "\n  query AdminCategories {\n    viewer {\n      email\n      permissions\n    }\n    categories {\n      id\n      parentId\n      name\n      abbreviation\n      description\n      comingSoon\n      state\n      depth\n      path\n      roadmaps\n      totalRoadmaps\n      published\n      canHaveChildren\n      ownSchedule\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n    schedules {\n      id\n      name\n    }\n  }\n": typeof types.AdminCategoriesDocument,
    "\n  query AdminLabels {\n    viewer {\n      email\n      permissions\n    }\n    labels\n  }\n": typeof types.AdminLabelsDocument,
    "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n": typeof types.AdminNodeTypesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      path\n      depth\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      proposalWaiting\n      access\n    }\n  }\n": typeof types.AdminRoadmapsDocument,
    "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      categoryPath\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n      access\n      accessCondition\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": typeof types.EditorDraftDocument,
    "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      categoryPath\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": typeof types.PreviewDraftDocument,
    "\n  query AdminSchedules {\n    viewer {\n      email\n      permissions\n    }\n    schedules {\n      id\n      name\n      description\n      rules\n      categories\n      roadmaps\n    }\n    periods {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n  }\n": typeof types.AdminSchedulesDocument,
    "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n      timeZone\n      siteTimeZone\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n": typeof types.AdminUsersDocument,
    "\n  query HomeCategories {\n    labels\n    categoryCards {\n      id\n      name\n      abbreviation\n      context\n      top\n      status\n      rows {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n": typeof types.HomeCategoriesDocument,
    "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n      timeZone\n      siteTimeZone\n      reminderDays\n      hasCalendarFeed\n    }\n    remindersAvailable\n    reminderHour\n  }\n": typeof types.ProfileDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      categoryPath\n      graph\n      personal {\n        hideInapplicable\n        progress\n        startedOn\n        doneOn\n        remind\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    remindersAvailable\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PublicRoadmapDocument,
    "\n  mutation AccountSignOut {\n    signOut\n  }\n": typeof types.AccountSignOutDocument,
    "\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n": typeof types.AdminShellViewerDocument,
    "\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n": typeof types.SaveAttributeDocument,
    "\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n": typeof types.SetAttributeArchivedDocument,
    "\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n": typeof types.ReorderAttributesDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": typeof types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": typeof types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": typeof types.RestoreBucketDocument,
    "\n  mutation CreateCalendarFeed {\n    createCalendarFeed\n  }\n": typeof types.CreateCalendarFeedDocument,
    "\n  mutation RemoveCalendarFeed {\n    removeCalendarFeed\n  }\n": typeof types.RemoveCalendarFeedDocument,
    "\n  mutation SaveCategory($id: PublicID, $parentId: PublicID, $name: String!, $abbreviation: String, $description: String, $comingSoon: Boolean) {\n    saveCategory(id: $id, parentId: $parentId, name: $name, abbreviation: $abbreviation, description: $description, comingSoon: $comingSoon) {\n      id\n    }\n  }\n": typeof types.SaveCategoryDocument,
    "\n  mutation SetCategorySchedule($id: PublicID!, $scheduleId: PublicID) {\n    setCategorySchedule(id: $id, scheduleId: $scheduleId) {\n      id\n    }\n  }\n": typeof types.SetCategoryScheduleDocument,
    "\n  mutation MoveCategory($id: PublicID!, $parentId: PublicID) {\n    moveCategory(id: $id, parentId: $parentId) {\n      id\n    }\n  }\n": typeof types.MoveCategoryDocument,
    "\n  mutation ReorderCategories($ids: [PublicID!]!) {\n    reorderCategories(ids: $ids)\n  }\n": typeof types.ReorderCategoriesDocument,
    "\n  mutation SetCategoryArchived($id: PublicID!, $archived: Boolean!) {\n    setCategoryArchived(id: $id, archived: $archived) {\n      id\n    }\n  }\n": typeof types.SetCategoryArchivedDocument,
    "\n  mutation DeleteCategory($id: PublicID!) {\n    deleteCategory(id: $id)\n  }\n": typeof types.DeleteCategoryDocument,
    "\n  mutation CloneCategory($id: PublicID!, $name: String!) {\n    cloneCategory(id: $id, name: $name) {\n      id\n    }\n  }\n": typeof types.CloneCategoryDocument,
    "\n  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $period: String, $year: Int) {\n    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n": typeof types.CloneRoadmapDocument,
    "\n  mutation SetLabels($labels: JSON!) {\n    setLabels(labels: $labels)\n  }\n": typeof types.SetLabelsDocument,
    "\n  mutation CreateRoadmap($title: String!, $categoryId: PublicID!, $period: String, $year: Int) {\n    createRoadmap(title: $title, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n": typeof types.CreateRoadmapDocument,
    "\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n": typeof types.SaveNodeTypeDocument,
    "\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": typeof types.SaveAnswersDocument,
    "\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": typeof types.FollowRoadmapDocument,
    "\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": typeof types.SetHideInapplicableDocument,
    "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n      doneOn\n    }\n  }\n": typeof types.SetStepStatusDocument,
    "\n  mutation SetRoadmapReminders($roadmapId: PublicID!, $on: Boolean!) {\n    setRoadmapReminders(roadmapId: $roadmapId, on: $on) {\n      roadmapId\n      remind\n    }\n  }\n": typeof types.SetRoadmapRemindersDocument,
    "\n  mutation SetRoadmapStart($roadmapId: PublicID!, $startedOn: String) {\n    setRoadmapStart(roadmapId: $roadmapId, startedOn: $startedOn) {\n      roadmapId\n      startedOn\n    }\n  }\n": typeof types.SetRoadmapStartDocument,
    "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": typeof types.SaveProfileAnswersDocument,
    "\n  mutation SetReminderDays($days: [Int!]!) {\n    setReminderDays(days: $days) {\n      reminderDays\n    }\n  }\n": typeof types.SetReminderDaysDocument,
    "\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n": typeof types.UnpublishRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n      timeZone\n    }\n  }\n": typeof types.SiteHeaderViewerDocument,
    "\n  mutation SetProfileTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n": typeof types.SetProfileTimeZoneDocument,
    "\n  mutation SyncTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n": typeof types.SyncTimeZoneDocument,
    "\n  mutation UnsubscribeReminders($token: String!) {\n    unsubscribeReminders(token: $token)\n  }\n": typeof types.UnsubscribeRemindersDocument,
    "\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n": typeof types.UpdateUserAccessDocument,
    "\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n": typeof types.SetMemberValuesDocument,
    "\n  mutation SetRoadmapAccess($roadmapId: PublicID!, $access: String!, $condition: JSON) {\n    setRoadmapAccess(roadmapId: $roadmapId, access: $access, condition: $condition) {\n      access\n      accessCondition\n    }\n  }\n": typeof types.SetRoadmapAccessDocument,
    "\n  query TermSchedules {\n    schedules {\n      id\n      name\n      rules\n    }\n  }\n": typeof types.TermSchedulesDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $period: String!, $year: Int!, $scheduleId: PublicID) {\n    setRoadmapTerm(roadmapId: $roadmapId, period: $period, year: $year, scheduleId: $scheduleId) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": typeof types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": typeof types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": typeof types.SetDeadlinesLockedDocument,
    "\n  query AssistantStatus {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n  }\n": typeof types.AssistantStatusDocument,
    "\n  query AssistantPanel($roadmapId: PublicID!) {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n    roadmapSources(roadmapId: $roadmapId) {\n      id\n      kind\n      name\n      url\n      pages\n      chars\n      checkError\n    }\n    assistantRuns(roadmapId: $roadmapId) {\n      id\n      kind\n      status\n      instruction\n      summary\n      errorMessage\n      createdAt\n      tokensIn\n      tokensOut\n    }\n  }\n": typeof types.AssistantPanelDocument,
    "\n  query AssistantRunReview($id: PublicID!) {\n    assistantRun(id: $id) {\n      id\n      kind\n      status\n      summary\n      changes {\n        added\n        changed\n        removed {\n          nodeId\n          title\n        }\n        moved\n        stages {\n          stageId\n          change\n          label\n          was\n          atNodeId\n        }\n      }\n      errorMessage\n      proposalDoc\n      proposedConfig {\n        id\n        kind\n        key\n        name\n        detail\n        why\n      }\n      citations {\n        nodeId\n        source\n        sourceName\n        page\n        quote\n      }\n    }\n  }\n": typeof types.AssistantRunReviewDocument,
    "\n  mutation AddUrlSource($roadmapId: PublicID!, $url: String!) {\n    addUrlSource(roadmapId: $roadmapId, url: $url) {\n      id\n    }\n  }\n": typeof types.AddUrlSourceDocument,
    "\n  mutation RemoveSource($roadmapId: PublicID!, $id: PublicID!) {\n    removeSource(roadmapId: $roadmapId, id: $id)\n  }\n": typeof types.RemoveSourceDocument,
    "\n  mutation StartAssistantDraft($roadmapId: PublicID!, $instruction: String) {\n    startAssistantDraft(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n": typeof types.StartAssistantDraftDocument,
    "\n  mutation StartAssistantRevise($roadmapId: PublicID!, $instruction: String!) {\n    startAssistantRevise(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n": typeof types.StartAssistantReviseDocument,
    "\n  mutation StopAssistantRun($id: PublicID!) {\n    stopAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n": typeof types.StopAssistantRunDocument,
    "\n  query AssistantRunEvents($id: PublicID!, $after: String) {\n    assistantRunEvents(id: $id, after: $after) {\n      cursor\n      events {\n        id\n        type\n        text\n        ok\n        n\n      }\n    }\n  }\n": typeof types.AssistantRunEventsDocument,
    "\n  mutation ApplyAssistantRun($id: PublicID!, $baseRev: Int!, $accept: [String!]) {\n    applyAssistantRun(id: $id, baseRev: $baseRev, accept: $accept)\n  }\n": typeof types.ApplyAssistantRunDocument,
    "\n  mutation DiscardAssistantRun($id: PublicID!) {\n    discardAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n": typeof types.DiscardAssistantRunDocument,
    "\n  query AssistantRunPreview($id: PublicID!) {\n    assistantRunPreview(id: $id) {\n      doc\n      added\n      changed\n    }\n  }\n": typeof types.AssistantRunPreviewDocument,
    "\n  query SourceRecheck($roadmapId: PublicID!) {\n    sourceRecheck(roadmapId: $roadmapId) {\n      mode\n      days\n      checkedAt\n    }\n  }\n": typeof types.SourceRecheckDocument,
    "\n  mutation SetSourceRecheck($roadmapId: PublicID!, $mode: String, $days: Int) {\n    setSourceRecheck(roadmapId: $roadmapId, mode: $mode, days: $days) {\n      mode\n      days\n      checkedAt\n    }\n  }\n": typeof types.SetSourceRecheckDocument,
    "\n  mutation CheckSourcesNow($roadmapId: PublicID!) {\n    checkSourcesNow(roadmapId: $roadmapId) {\n      checked\n      changed\n      failed\n      deferred\n      run {\n        id\n      }\n    }\n  }\n": typeof types.CheckSourcesNowDocument,
    "\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": typeof types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": typeof types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishRoadmapDocument,
    "\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": typeof types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": typeof types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": typeof types.PublishBucketDocument,
    "\n  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {\n    saveSchedule(id: $id, name: $name, description: $description) {\n      id\n    }\n  }\n": typeof types.SaveScheduleDocument,
    "\n  mutation CopySchedule($id: PublicID!, $name: String!) {\n    copySchedule(id: $id, name: $name) {\n      id\n    }\n  }\n": typeof types.CopyScheduleDocument,
    "\n  mutation DeleteSchedule($id: PublicID!) {\n    deleteSchedule(id: $id)\n  }\n": typeof types.DeleteScheduleDocument,
    "\n  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {\n    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {\n      id\n    }\n  }\n": typeof types.SetScheduleRuleDocument,
    "\n  mutation SavePeriod($key: String!, $name: String!, $description: String) {\n    savePeriod(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n": typeof types.SavePeriodDocument,
    "\n  mutation ReorderPeriods($keys: [String!]!) {\n    reorderPeriods(keys: $keys) {\n      key\n    }\n  }\n": typeof types.ReorderPeriodsDocument,
    "\n  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {\n    setPeriodArchived(key: $key, archived: $archived) {\n      key\n    }\n  }\n": typeof types.SetPeriodArchivedDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {\n    saveDeadlineType(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n": typeof types.SaveDeadlineTypeDocument,
    "\n  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {\n    archiveDeadlineType(key: $key, archived: $archived) {\n      key\n    }\n  }\n": typeof types.ArchiveDeadlineTypeDocument,
    "\n  fragment AttributeFields on Attribute {\n    key\n    name\n    question\n    noun\n    kind\n    min\n    max\n    placeholder\n    source\n    options {\n      key\n      label\n      statement\n    }\n  }\n": typeof types.AttributeFieldsFragmentDoc,
    "\n  query AccessViewer {\n    viewer {\n      permissions\n    }\n  }\n": typeof types.AccessViewerDocument,
};
const documents: Documents = {
    "\n  query AdminAttributes {\n    viewer {\n      email\n      permissions\n    }\n    adminAttributes {\n      id\n      key\n      name\n      question\n      noun\n      kind\n      min\n      max\n      placeholder\n      source\n      idpClaim\n      state\n      options {\n        key\n        label\n        statement\n        idpValue\n      }\n    }\n  }\n": types.AdminAttributesDocument,
    "\n  query EditorBucket($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    bucketDraft(bucketId: $id) {\n      bucketId\n      versionId\n      rev\n      doc\n      title\n      isPublished\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.EditorBucketDocument,
    "\n  query AdminBuckets {\n    viewer {\n      email\n      permissions\n    }\n    buckets {\n      id\n      slug\n      title\n      state\n      isPublished\n      items\n      inUse\n    }\n  }\n": types.AdminBucketsDocument,
    "\n  query AdminCategoryDetail {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      name\n      abbreviation\n      description\n      state\n      depth\n      path\n      schedule {\n        name\n        inherited\n        from\n      }\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      access\n    }\n  }\n": types.AdminCategoryDetailDocument,
    "\n  query AdminCategories {\n    viewer {\n      email\n      permissions\n    }\n    categories {\n      id\n      parentId\n      name\n      abbreviation\n      description\n      comingSoon\n      state\n      depth\n      path\n      roadmaps\n      totalRoadmaps\n      published\n      canHaveChildren\n      ownSchedule\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n    schedules {\n      id\n      name\n    }\n  }\n": types.AdminCategoriesDocument,
    "\n  query AdminLabels {\n    viewer {\n      email\n      permissions\n    }\n    labels\n  }\n": types.AdminLabelsDocument,
    "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n": types.AdminNodeTypesDocument,
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      path\n      depth\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      proposalWaiting\n      access\n    }\n  }\n": types.AdminRoadmapsDocument,
    "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      categoryPath\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n      access\n      accessCondition\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.EditorDraftDocument,
    "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      categoryPath\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n": types.PreviewDraftDocument,
    "\n  query AdminSchedules {\n    viewer {\n      email\n      permissions\n    }\n    schedules {\n      id\n      name\n      description\n      rules\n      categories\n      roadmaps\n    }\n    periods {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n  }\n": types.AdminSchedulesDocument,
    "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n      timeZone\n      siteTimeZone\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n": types.AdminUsersDocument,
    "\n  query HomeCategories {\n    labels\n    categoryCards {\n      id\n      name\n      abbreviation\n      context\n      top\n      status\n      rows {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n": types.HomeCategoriesDocument,
    "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n      timeZone\n      siteTimeZone\n      reminderDays\n      hasCalendarFeed\n    }\n    remindersAvailable\n    reminderHour\n  }\n": types.ProfileDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      categoryPath\n      graph\n      personal {\n        hideInapplicable\n        progress\n        startedOn\n        doneOn\n        remind\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    remindersAvailable\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PublicRoadmapDocument,
    "\n  mutation AccountSignOut {\n    signOut\n  }\n": types.AccountSignOutDocument,
    "\n  query AdminShellViewer {\n    viewer {\n      roles\n      permissions\n    }\n  }\n": types.AdminShellViewerDocument,
    "\n  mutation SaveAttribute($input: JSON!) {\n    saveAttribute(input: $input) {\n      id\n    }\n  }\n": types.SaveAttributeDocument,
    "\n  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {\n    setAttributeArchived(id: $id, archived: $archived) {\n      id\n      state\n    }\n  }\n": types.SetAttributeArchivedDocument,
    "\n  mutation ReorderAttributes($ids: [PublicID!]!) {\n    reorderAttributes(ids: $ids)\n  }\n": types.ReorderAttributesDocument,
    "\n  mutation CreateBucket($title: String!) {\n    createBucket(title: $title) {\n      id\n    }\n  }\n": types.CreateBucketDocument,
    "\n  mutation RenameBucket($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketDocument,
    "\n  mutation ArchiveBucket($bucketId: PublicID!) {\n    archiveBucket(bucketId: $bucketId)\n  }\n": types.ArchiveBucketDocument,
    "\n  mutation RestoreBucket($bucketId: PublicID!) {\n    restoreBucket(bucketId: $bucketId)\n  }\n": types.RestoreBucketDocument,
    "\n  mutation CreateCalendarFeed {\n    createCalendarFeed\n  }\n": types.CreateCalendarFeedDocument,
    "\n  mutation RemoveCalendarFeed {\n    removeCalendarFeed\n  }\n": types.RemoveCalendarFeedDocument,
    "\n  mutation SaveCategory($id: PublicID, $parentId: PublicID, $name: String!, $abbreviation: String, $description: String, $comingSoon: Boolean) {\n    saveCategory(id: $id, parentId: $parentId, name: $name, abbreviation: $abbreviation, description: $description, comingSoon: $comingSoon) {\n      id\n    }\n  }\n": types.SaveCategoryDocument,
    "\n  mutation SetCategorySchedule($id: PublicID!, $scheduleId: PublicID) {\n    setCategorySchedule(id: $id, scheduleId: $scheduleId) {\n      id\n    }\n  }\n": types.SetCategoryScheduleDocument,
    "\n  mutation MoveCategory($id: PublicID!, $parentId: PublicID) {\n    moveCategory(id: $id, parentId: $parentId) {\n      id\n    }\n  }\n": types.MoveCategoryDocument,
    "\n  mutation ReorderCategories($ids: [PublicID!]!) {\n    reorderCategories(ids: $ids)\n  }\n": types.ReorderCategoriesDocument,
    "\n  mutation SetCategoryArchived($id: PublicID!, $archived: Boolean!) {\n    setCategoryArchived(id: $id, archived: $archived) {\n      id\n    }\n  }\n": types.SetCategoryArchivedDocument,
    "\n  mutation DeleteCategory($id: PublicID!) {\n    deleteCategory(id: $id)\n  }\n": types.DeleteCategoryDocument,
    "\n  mutation CloneCategory($id: PublicID!, $name: String!) {\n    cloneCategory(id: $id, name: $name) {\n      id\n    }\n  }\n": types.CloneCategoryDocument,
    "\n  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $period: String, $year: Int) {\n    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n": types.CloneRoadmapDocument,
    "\n  mutation SetLabels($labels: JSON!) {\n    setLabels(labels: $labels)\n  }\n": types.SetLabelsDocument,
    "\n  mutation CreateRoadmap($title: String!, $categoryId: PublicID!, $period: String, $year: Int) {\n    createRoadmap(title: $title, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n": types.CreateRoadmapDocument,
    "\n  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {\n    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {\n      key\n    }\n  }\n": types.SaveNodeTypeDocument,
    "\n  mutation SaveAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": types.SaveAnswersDocument,
    "\n  mutation FollowRoadmap($roadmapId: PublicID!) {\n    followRoadmap(roadmapId: $roadmapId) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": types.FollowRoadmapDocument,
    "\n  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {\n    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {\n      roadmapId\n      hideInapplicable\n    }\n  }\n": types.SetHideInapplicableDocument,
    "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n      doneOn\n    }\n  }\n": types.SetStepStatusDocument,
    "\n  mutation SetRoadmapReminders($roadmapId: PublicID!, $on: Boolean!) {\n    setRoadmapReminders(roadmapId: $roadmapId, on: $on) {\n      roadmapId\n      remind\n    }\n  }\n": types.SetRoadmapRemindersDocument,
    "\n  mutation SetRoadmapStart($roadmapId: PublicID!, $startedOn: String) {\n    setRoadmapStart(roadmapId: $roadmapId, startedOn: $startedOn) {\n      roadmapId\n      startedOn\n    }\n  }\n": types.SetRoadmapStartDocument,
    "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n": types.SaveProfileAnswersDocument,
    "\n  mutation SetReminderDays($days: [Int!]!) {\n    setReminderDays(days: $days) {\n      reminderDays\n    }\n  }\n": types.SetReminderDaysDocument,
    "\n  mutation UnpublishRoadmap($roadmapId: PublicID!) {\n    unpublishRoadmap(roadmapId: $roadmapId)\n  }\n": types.UnpublishRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n      timeZone\n    }\n  }\n": types.SiteHeaderViewerDocument,
    "\n  mutation SetProfileTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n": types.SetProfileTimeZoneDocument,
    "\n  mutation SyncTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n": types.SyncTimeZoneDocument,
    "\n  mutation UnsubscribeReminders($token: String!) {\n    unsubscribeReminders(token: $token)\n  }\n": types.UnsubscribeRemindersDocument,
    "\n  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {\n    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {\n      id\n      roles\n      disabled\n    }\n  }\n": types.UpdateUserAccessDocument,
    "\n  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {\n    setMemberValues(userId: $userId, values: $values) {\n      id\n      answers\n    }\n  }\n": types.SetMemberValuesDocument,
    "\n  mutation SetRoadmapAccess($roadmapId: PublicID!, $access: String!, $condition: JSON) {\n    setRoadmapAccess(roadmapId: $roadmapId, access: $access, condition: $condition) {\n      access\n      accessCondition\n    }\n  }\n": types.SetRoadmapAccessDocument,
    "\n  query TermSchedules {\n    schedules {\n      id\n      name\n      rules\n    }\n  }\n": types.TermSchedulesDocument,
    "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $period: String!, $year: Int!, $scheduleId: PublicID) {\n    setRoadmapTerm(roadmapId: $roadmapId, period: $period, year: $year, scheduleId: $scheduleId) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": types.SetRoadmapTermDocument,
    "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": types.SetTermDateDocument,
    "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n": types.SetDeadlinesLockedDocument,
    "\n  query AssistantStatus {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n  }\n": types.AssistantStatusDocument,
    "\n  query AssistantPanel($roadmapId: PublicID!) {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n    roadmapSources(roadmapId: $roadmapId) {\n      id\n      kind\n      name\n      url\n      pages\n      chars\n      checkError\n    }\n    assistantRuns(roadmapId: $roadmapId) {\n      id\n      kind\n      status\n      instruction\n      summary\n      errorMessage\n      createdAt\n      tokensIn\n      tokensOut\n    }\n  }\n": types.AssistantPanelDocument,
    "\n  query AssistantRunReview($id: PublicID!) {\n    assistantRun(id: $id) {\n      id\n      kind\n      status\n      summary\n      changes {\n        added\n        changed\n        removed {\n          nodeId\n          title\n        }\n        moved\n        stages {\n          stageId\n          change\n          label\n          was\n          atNodeId\n        }\n      }\n      errorMessage\n      proposalDoc\n      proposedConfig {\n        id\n        kind\n        key\n        name\n        detail\n        why\n      }\n      citations {\n        nodeId\n        source\n        sourceName\n        page\n        quote\n      }\n    }\n  }\n": types.AssistantRunReviewDocument,
    "\n  mutation AddUrlSource($roadmapId: PublicID!, $url: String!) {\n    addUrlSource(roadmapId: $roadmapId, url: $url) {\n      id\n    }\n  }\n": types.AddUrlSourceDocument,
    "\n  mutation RemoveSource($roadmapId: PublicID!, $id: PublicID!) {\n    removeSource(roadmapId: $roadmapId, id: $id)\n  }\n": types.RemoveSourceDocument,
    "\n  mutation StartAssistantDraft($roadmapId: PublicID!, $instruction: String) {\n    startAssistantDraft(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n": types.StartAssistantDraftDocument,
    "\n  mutation StartAssistantRevise($roadmapId: PublicID!, $instruction: String!) {\n    startAssistantRevise(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n": types.StartAssistantReviseDocument,
    "\n  mutation StopAssistantRun($id: PublicID!) {\n    stopAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n": types.StopAssistantRunDocument,
    "\n  query AssistantRunEvents($id: PublicID!, $after: String) {\n    assistantRunEvents(id: $id, after: $after) {\n      cursor\n      events {\n        id\n        type\n        text\n        ok\n        n\n      }\n    }\n  }\n": types.AssistantRunEventsDocument,
    "\n  mutation ApplyAssistantRun($id: PublicID!, $baseRev: Int!, $accept: [String!]) {\n    applyAssistantRun(id: $id, baseRev: $baseRev, accept: $accept)\n  }\n": types.ApplyAssistantRunDocument,
    "\n  mutation DiscardAssistantRun($id: PublicID!) {\n    discardAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n": types.DiscardAssistantRunDocument,
    "\n  query AssistantRunPreview($id: PublicID!) {\n    assistantRunPreview(id: $id) {\n      doc\n      added\n      changed\n    }\n  }\n": types.AssistantRunPreviewDocument,
    "\n  query SourceRecheck($roadmapId: PublicID!) {\n    sourceRecheck(roadmapId: $roadmapId) {\n      mode\n      days\n      checkedAt\n    }\n  }\n": types.SourceRecheckDocument,
    "\n  mutation SetSourceRecheck($roadmapId: PublicID!, $mode: String, $days: Int) {\n    setSourceRecheck(roadmapId: $roadmapId, mode: $mode, days: $days) {\n      mode\n      days\n      checkedAt\n    }\n  }\n": types.SetSourceRecheckDocument,
    "\n  mutation CheckSourcesNow($roadmapId: PublicID!) {\n    checkSourcesNow(roadmapId: $roadmapId) {\n      checked\n      changed\n      failed\n      deferred\n      run {\n        id\n      }\n    }\n  }\n": types.CheckSourcesNowDocument,
    "\n  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: PublicID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishRoadmapDocument,
    "\n  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {\n    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {\n      rev\n      problems\n    }\n  }\n": types.SaveBucketDraftDocument,
    "\n  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {\n    renameBucket(bucketId: $bucketId, title: $title)\n  }\n": types.RenameBucketFromEditorDocument,
    "\n  mutation PublishBucket($bucketId: PublicID!) {\n    publishBucket(bucketId: $bucketId) {\n      ok\n      problems\n      blockedRoadmaps\n      draft {\n        rev\n        versionId\n      }\n    }\n  }\n": types.PublishBucketDocument,
    "\n  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {\n    saveSchedule(id: $id, name: $name, description: $description) {\n      id\n    }\n  }\n": types.SaveScheduleDocument,
    "\n  mutation CopySchedule($id: PublicID!, $name: String!) {\n    copySchedule(id: $id, name: $name) {\n      id\n    }\n  }\n": types.CopyScheduleDocument,
    "\n  mutation DeleteSchedule($id: PublicID!) {\n    deleteSchedule(id: $id)\n  }\n": types.DeleteScheduleDocument,
    "\n  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {\n    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {\n      id\n    }\n  }\n": types.SetScheduleRuleDocument,
    "\n  mutation SavePeriod($key: String!, $name: String!, $description: String) {\n    savePeriod(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n": types.SavePeriodDocument,
    "\n  mutation ReorderPeriods($keys: [String!]!) {\n    reorderPeriods(keys: $keys) {\n      key\n    }\n  }\n": types.ReorderPeriodsDocument,
    "\n  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {\n    setPeriodArchived(key: $key, archived: $archived) {\n      key\n    }\n  }\n": types.SetPeriodArchivedDocument,
    "\n  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {\n    saveDeadlineType(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n": types.SaveDeadlineTypeDocument,
    "\n  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {\n    archiveDeadlineType(key: $key, archived: $archived) {\n      key\n    }\n  }\n": types.ArchiveDeadlineTypeDocument,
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
export function graphql(source: "\n  query AdminCategoryDetail {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      name\n      abbreviation\n      description\n      state\n      depth\n      path\n      schedule {\n        name\n        inherited\n        from\n      }\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      access\n    }\n  }\n"): (typeof documents)["\n  query AdminCategoryDetail {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      name\n      abbreviation\n      description\n      state\n      depth\n      path\n      schedule {\n        name\n        inherited\n        from\n      }\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      access\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminCategories {\n    viewer {\n      email\n      permissions\n    }\n    categories {\n      id\n      parentId\n      name\n      abbreviation\n      description\n      comingSoon\n      state\n      depth\n      path\n      roadmaps\n      totalRoadmaps\n      published\n      canHaveChildren\n      ownSchedule\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n    schedules {\n      id\n      name\n    }\n  }\n"): (typeof documents)["\n  query AdminCategories {\n    viewer {\n      email\n      permissions\n    }\n    categories {\n      id\n      parentId\n      name\n      abbreviation\n      description\n      comingSoon\n      state\n      depth\n      path\n      roadmaps\n      totalRoadmaps\n      published\n      canHaveChildren\n      ownSchedule\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n    schedules {\n      id\n      name\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminLabels {\n    viewer {\n      email\n      permissions\n    }\n    labels\n  }\n"): (typeof documents)["\n  query AdminLabels {\n    viewer {\n      email\n      permissions\n    }\n    labels\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query AdminNodeTypes {\n    viewer {\n      email\n      permissions\n    }\n    registry {\n      kind\n      key\n      spec\n      state\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      path\n      depth\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      proposalWaiting\n      access\n    }\n  }\n"): (typeof documents)["\n  query AdminRoadmaps {\n    viewer {\n      email\n      permissions\n    }\n    periods {\n      key\n      name\n      state\n    }\n    categories {\n      id\n      path\n      depth\n      state\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      categoryId\n      categoryPath\n      term\n      isPublished\n      needsReview\n      proposalWaiting\n      access\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      categoryPath\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n      access\n      accessCondition\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query EditorDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      categoryPath\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n      term\n      termDates\n      deadlinesLocked\n      isPublished\n      access\n      accessCondition\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      categoryPath\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"): (typeof documents)["\n  query PreviewDraft($id: PublicID!) {\n    viewer {\n      email\n      permissions\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      categoryPath\n      termDates\n      isPublished\n    }\n    publishedBuckets {\n      id\n      title\n      doc\n    }\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n      keyboardShortcut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminSchedules {\n    viewer {\n      email\n      permissions\n    }\n    schedules {\n      id\n      name\n      description\n      rules\n      categories\n      roadmaps\n    }\n    periods {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n  }\n"): (typeof documents)["\n  query AdminSchedules {\n    viewer {\n      email\n      permissions\n    }\n    schedules {\n      id\n      name\n      description\n      rules\n      categories\n      roadmaps\n    }\n    periods {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n    deadlineTypes {\n      key\n      name\n      description\n      position\n      state\n      inUse\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n      timeZone\n      siteTimeZone\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n"): (typeof documents)["\n  query AdminUsers {\n    viewer {\n      id\n      email\n      permissions\n      timeZone\n      siteTimeZone\n    }\n    users {\n      id\n      email\n      name\n      roles\n      providerRoles\n      disabled\n      lastSignInAt\n      createdAt\n      answers\n    }\n    attributes {\n      ...AttributeFields\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomeCategories {\n    labels\n    categoryCards {\n      id\n      name\n      abbreviation\n      context\n      top\n      status\n      rows {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n"): (typeof documents)["\n  query HomeCategories {\n    labels\n    categoryCards {\n      id\n      name\n      abbreviation\n      context\n      top\n      status\n      rows {\n        key\n        name\n        status\n        roadmaps {\n          slug\n          title\n        }\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n      timeZone\n      siteTimeZone\n      reminderDays\n      hasCalendarFeed\n    }\n    remindersAvailable\n    reminderHour\n  }\n"): (typeof documents)["\n  query Profile {\n    attributes {\n      ...AttributeFields\n    }\n    viewer {\n      email\n      name\n      answers\n      timeZone\n      siteTimeZone\n      reminderDays\n      hasCalendarFeed\n    }\n    remindersAvailable\n    reminderHour\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      categoryPath\n      graph\n      personal {\n        hideInapplicable\n        progress\n        startedOn\n        doneOn\n        remind\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    remindersAvailable\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      categoryPath\n      graph\n      personal {\n        hideInapplicable\n        progress\n        startedOn\n        doneOn\n        remind\n      }\n    }\n    viewer {\n      answers\n      answerSources\n    }\n    remindersAvailable\n    attributes {\n      ...AttributeFields\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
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
export function graphql(source: "\n  mutation CreateCalendarFeed {\n    createCalendarFeed\n  }\n"): (typeof documents)["\n  mutation CreateCalendarFeed {\n    createCalendarFeed\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RemoveCalendarFeed {\n    removeCalendarFeed\n  }\n"): (typeof documents)["\n  mutation RemoveCalendarFeed {\n    removeCalendarFeed\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveCategory($id: PublicID, $parentId: PublicID, $name: String!, $abbreviation: String, $description: String, $comingSoon: Boolean) {\n    saveCategory(id: $id, parentId: $parentId, name: $name, abbreviation: $abbreviation, description: $description, comingSoon: $comingSoon) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SaveCategory($id: PublicID, $parentId: PublicID, $name: String!, $abbreviation: String, $description: String, $comingSoon: Boolean) {\n    saveCategory(id: $id, parentId: $parentId, name: $name, abbreviation: $abbreviation, description: $description, comingSoon: $comingSoon) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetCategorySchedule($id: PublicID!, $scheduleId: PublicID) {\n    setCategorySchedule(id: $id, scheduleId: $scheduleId) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SetCategorySchedule($id: PublicID!, $scheduleId: PublicID) {\n    setCategorySchedule(id: $id, scheduleId: $scheduleId) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation MoveCategory($id: PublicID!, $parentId: PublicID) {\n    moveCategory(id: $id, parentId: $parentId) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation MoveCategory($id: PublicID!, $parentId: PublicID) {\n    moveCategory(id: $id, parentId: $parentId) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ReorderCategories($ids: [PublicID!]!) {\n    reorderCategories(ids: $ids)\n  }\n"): (typeof documents)["\n  mutation ReorderCategories($ids: [PublicID!]!) {\n    reorderCategories(ids: $ids)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetCategoryArchived($id: PublicID!, $archived: Boolean!) {\n    setCategoryArchived(id: $id, archived: $archived) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SetCategoryArchived($id: PublicID!, $archived: Boolean!) {\n    setCategoryArchived(id: $id, archived: $archived) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeleteCategory($id: PublicID!) {\n    deleteCategory(id: $id)\n  }\n"): (typeof documents)["\n  mutation DeleteCategory($id: PublicID!) {\n    deleteCategory(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneCategory($id: PublicID!, $name: String!) {\n    cloneCategory(id: $id, name: $name) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneCategory($id: PublicID!, $name: String!) {\n    cloneCategory(id: $id, name: $name) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $period: String, $year: Int) {\n    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $period: String, $year: Int) {\n    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetLabels($labels: JSON!) {\n    setLabels(labels: $labels)\n  }\n"): (typeof documents)["\n  mutation SetLabels($labels: JSON!) {\n    setLabels(labels: $labels)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateRoadmap($title: String!, $categoryId: PublicID!, $period: String, $year: Int) {\n    createRoadmap(title: $title, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateRoadmap($title: String!, $categoryId: PublicID!, $period: String, $year: Int) {\n    createRoadmap(title: $title, categoryId: $categoryId, period: $period, year: $year) {\n      id\n    }\n  }\n"];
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
export function graphql(source: "\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n      doneOn\n    }\n  }\n"): (typeof documents)["\n  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {\n    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {\n      roadmapId\n      progress\n      doneOn\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetRoadmapReminders($roadmapId: PublicID!, $on: Boolean!) {\n    setRoadmapReminders(roadmapId: $roadmapId, on: $on) {\n      roadmapId\n      remind\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapReminders($roadmapId: PublicID!, $on: Boolean!) {\n    setRoadmapReminders(roadmapId: $roadmapId, on: $on) {\n      roadmapId\n      remind\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetRoadmapStart($roadmapId: PublicID!, $startedOn: String) {\n    setRoadmapStart(roadmapId: $roadmapId, startedOn: $startedOn) {\n      roadmapId\n      startedOn\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapStart($roadmapId: PublicID!, $startedOn: String) {\n    setRoadmapStart(roadmapId: $roadmapId, startedOn: $startedOn) {\n      roadmapId\n      startedOn\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"): (typeof documents)["\n  mutation SaveProfileAnswers($answers: JSON!) {\n    saveAnswers(answers: $answers) {\n      answers\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetReminderDays($days: [Int!]!) {\n    setReminderDays(days: $days) {\n      reminderDays\n    }\n  }\n"): (typeof documents)["\n  mutation SetReminderDays($days: [Int!]!) {\n    setReminderDays(days: $days) {\n      reminderDays\n    }\n  }\n"];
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
export function graphql(source: "\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n      timeZone\n    }\n  }\n"): (typeof documents)["\n  query SiteHeaderViewer {\n    viewer {\n      email\n      name\n      permissions\n      timeZone\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetProfileTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n"): (typeof documents)["\n  mutation SetProfileTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SyncTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n"): (typeof documents)["\n  mutation SyncTimeZone($timeZone: String) {\n    setTimeZone(timeZone: $timeZone) {\n      timeZone\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UnsubscribeReminders($token: String!) {\n    unsubscribeReminders(token: $token)\n  }\n"): (typeof documents)["\n  mutation UnsubscribeReminders($token: String!) {\n    unsubscribeReminders(token: $token)\n  }\n"];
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
export function graphql(source: "\n  mutation SetRoadmapAccess($roadmapId: PublicID!, $access: String!, $condition: JSON) {\n    setRoadmapAccess(roadmapId: $roadmapId, access: $access, condition: $condition) {\n      access\n      accessCondition\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapAccess($roadmapId: PublicID!, $access: String!, $condition: JSON) {\n    setRoadmapAccess(roadmapId: $roadmapId, access: $access, condition: $condition) {\n      access\n      accessCondition\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query TermSchedules {\n    schedules {\n      id\n      name\n      rules\n    }\n  }\n"): (typeof documents)["\n  query TermSchedules {\n    schedules {\n      id\n      name\n      rules\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $period: String!, $year: Int!, $scheduleId: PublicID) {\n    setRoadmapTerm(roadmapId: $roadmapId, period: $period, year: $year, scheduleId: $scheduleId) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation SetRoadmapTerm($roadmapId: PublicID!, $period: String!, $year: Int!, $scheduleId: PublicID) {\n    setRoadmapTerm(roadmapId: $roadmapId, period: $period, year: $year, scheduleId: $scheduleId) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {\n    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {\n    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {\n      term\n      termDates\n      locked\n      ownScheduleId\n      schedule {\n        id\n        name\n        inherited\n        from\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AssistantStatus {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n  }\n"): (typeof documents)["\n  query AssistantStatus {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AssistantPanel($roadmapId: PublicID!) {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n    roadmapSources(roadmapId: $roadmapId) {\n      id\n      kind\n      name\n      url\n      pages\n      chars\n      checkError\n    }\n    assistantRuns(roadmapId: $roadmapId) {\n      id\n      kind\n      status\n      instruction\n      summary\n      errorMessage\n      createdAt\n      tokensIn\n      tokensOut\n    }\n  }\n"): (typeof documents)["\n  query AssistantPanel($roadmapId: PublicID!) {\n    assistantStatus {\n      enabled\n      agents\n      mcpUrl\n      model\n      maxRunsPerDay\n      runsToday\n    }\n    roadmapSources(roadmapId: $roadmapId) {\n      id\n      kind\n      name\n      url\n      pages\n      chars\n      checkError\n    }\n    assistantRuns(roadmapId: $roadmapId) {\n      id\n      kind\n      status\n      instruction\n      summary\n      errorMessage\n      createdAt\n      tokensIn\n      tokensOut\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AssistantRunReview($id: PublicID!) {\n    assistantRun(id: $id) {\n      id\n      kind\n      status\n      summary\n      changes {\n        added\n        changed\n        removed {\n          nodeId\n          title\n        }\n        moved\n        stages {\n          stageId\n          change\n          label\n          was\n          atNodeId\n        }\n      }\n      errorMessage\n      proposalDoc\n      proposedConfig {\n        id\n        kind\n        key\n        name\n        detail\n        why\n      }\n      citations {\n        nodeId\n        source\n        sourceName\n        page\n        quote\n      }\n    }\n  }\n"): (typeof documents)["\n  query AssistantRunReview($id: PublicID!) {\n    assistantRun(id: $id) {\n      id\n      kind\n      status\n      summary\n      changes {\n        added\n        changed\n        removed {\n          nodeId\n          title\n        }\n        moved\n        stages {\n          stageId\n          change\n          label\n          was\n          atNodeId\n        }\n      }\n      errorMessage\n      proposalDoc\n      proposedConfig {\n        id\n        kind\n        key\n        name\n        detail\n        why\n      }\n      citations {\n        nodeId\n        source\n        sourceName\n        page\n        quote\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation AddUrlSource($roadmapId: PublicID!, $url: String!) {\n    addUrlSource(roadmapId: $roadmapId, url: $url) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation AddUrlSource($roadmapId: PublicID!, $url: String!) {\n    addUrlSource(roadmapId: $roadmapId, url: $url) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RemoveSource($roadmapId: PublicID!, $id: PublicID!) {\n    removeSource(roadmapId: $roadmapId, id: $id)\n  }\n"): (typeof documents)["\n  mutation RemoveSource($roadmapId: PublicID!, $id: PublicID!) {\n    removeSource(roadmapId: $roadmapId, id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation StartAssistantDraft($roadmapId: PublicID!, $instruction: String) {\n    startAssistantDraft(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n"): (typeof documents)["\n  mutation StartAssistantDraft($roadmapId: PublicID!, $instruction: String) {\n    startAssistantDraft(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation StartAssistantRevise($roadmapId: PublicID!, $instruction: String!) {\n    startAssistantRevise(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n"): (typeof documents)["\n  mutation StartAssistantRevise($roadmapId: PublicID!, $instruction: String!) {\n    startAssistantRevise(roadmapId: $roadmapId, instruction: $instruction) {\n      id\n      status\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation StopAssistantRun($id: PublicID!) {\n    stopAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n"): (typeof documents)["\n  mutation StopAssistantRun($id: PublicID!) {\n    stopAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AssistantRunEvents($id: PublicID!, $after: String) {\n    assistantRunEvents(id: $id, after: $after) {\n      cursor\n      events {\n        id\n        type\n        text\n        ok\n        n\n      }\n    }\n  }\n"): (typeof documents)["\n  query AssistantRunEvents($id: PublicID!, $after: String) {\n    assistantRunEvents(id: $id, after: $after) {\n      cursor\n      events {\n        id\n        type\n        text\n        ok\n        n\n      }\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ApplyAssistantRun($id: PublicID!, $baseRev: Int!, $accept: [String!]) {\n    applyAssistantRun(id: $id, baseRev: $baseRev, accept: $accept)\n  }\n"): (typeof documents)["\n  mutation ApplyAssistantRun($id: PublicID!, $baseRev: Int!, $accept: [String!]) {\n    applyAssistantRun(id: $id, baseRev: $baseRev, accept: $accept)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DiscardAssistantRun($id: PublicID!) {\n    discardAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n"): (typeof documents)["\n  mutation DiscardAssistantRun($id: PublicID!) {\n    discardAssistantRun(id: $id) {\n      id\n      status\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query AssistantRunPreview($id: PublicID!) {\n    assistantRunPreview(id: $id) {\n      doc\n      added\n      changed\n    }\n  }\n"): (typeof documents)["\n  query AssistantRunPreview($id: PublicID!) {\n    assistantRunPreview(id: $id) {\n      doc\n      added\n      changed\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query SourceRecheck($roadmapId: PublicID!) {\n    sourceRecheck(roadmapId: $roadmapId) {\n      mode\n      days\n      checkedAt\n    }\n  }\n"): (typeof documents)["\n  query SourceRecheck($roadmapId: PublicID!) {\n    sourceRecheck(roadmapId: $roadmapId) {\n      mode\n      days\n      checkedAt\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetSourceRecheck($roadmapId: PublicID!, $mode: String, $days: Int) {\n    setSourceRecheck(roadmapId: $roadmapId, mode: $mode, days: $days) {\n      mode\n      days\n      checkedAt\n    }\n  }\n"): (typeof documents)["\n  mutation SetSourceRecheck($roadmapId: PublicID!, $mode: String, $days: Int) {\n    setSourceRecheck(roadmapId: $roadmapId, mode: $mode, days: $days) {\n      mode\n      days\n      checkedAt\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CheckSourcesNow($roadmapId: PublicID!) {\n    checkSourcesNow(roadmapId: $roadmapId) {\n      checked\n      changed\n      failed\n      deferred\n      run {\n        id\n      }\n    }\n  }\n"): (typeof documents)["\n  mutation CheckSourcesNow($roadmapId: PublicID!) {\n    checkSourcesNow(roadmapId: $roadmapId) {\n      checked\n      changed\n      failed\n      deferred\n      run {\n        id\n      }\n    }\n  }\n"];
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
export function graphql(source: "\n  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {\n    saveSchedule(id: $id, name: $name, description: $description) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {\n    saveSchedule(id: $id, name: $name, description: $description) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CopySchedule($id: PublicID!, $name: String!) {\n    copySchedule(id: $id, name: $name) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CopySchedule($id: PublicID!, $name: String!) {\n    copySchedule(id: $id, name: $name) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeleteSchedule($id: PublicID!) {\n    deleteSchedule(id: $id)\n  }\n"): (typeof documents)["\n  mutation DeleteSchedule($id: PublicID!) {\n    deleteSchedule(id: $id)\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {\n    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {\n    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SavePeriod($key: String!, $name: String!, $description: String) {\n    savePeriod(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SavePeriod($key: String!, $name: String!, $description: String) {\n    savePeriod(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ReorderPeriods($keys: [String!]!) {\n    reorderPeriods(keys: $keys) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation ReorderPeriods($keys: [String!]!) {\n    reorderPeriods(keys: $keys) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {\n    setPeriodArchived(key: $key, archived: $archived) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {\n    setPeriodArchived(key: $key, archived: $archived) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {\n    saveDeadlineType(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {\n    saveDeadlineType(key: $key, name: $name, description: $description) {\n      key\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {\n    archiveDeadlineType(key: $key, archived: $archived) {\n      key\n    }\n  }\n"): (typeof documents)["\n  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {\n    archiveDeadlineType(key: $key, archived: $archived) {\n      key\n    }\n  }\n"];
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