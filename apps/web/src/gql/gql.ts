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
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      program\n      degree\n      isPublished\n    }\n  }\n": typeof types.AdminRoadmapsDocument,
    "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.EditorDraftDocument,
    "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PreviewDraftDocument,
    "\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n": typeof types.HomeRoadmapsDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": typeof types.PublicRoadmapDocument,
    "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n": typeof types.SignInDocument,
    "\n  mutation CreateRoadmap($title: String!, $program: String!, $degree: String!) {\n    createRoadmap(title: $title, program: $program, degree: $degree) {\n      id\n    }\n  }\n": typeof types.CreateRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": typeof types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": typeof types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n    }\n  }\n": typeof types.PublishRoadmapDocument,
};
const documents: Documents = {
    "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      program\n      degree\n      isPublished\n    }\n  }\n": types.AdminRoadmapsDocument,
    "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.EditorDraftDocument,
    "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PreviewDraftDocument,
    "\n  query HomeRoadmaps {\n    roadmaps {\n      id\n      slug\n      title\n      program\n      degree\n    }\n  }\n": types.HomeRoadmapsDocument,
    "\n  query PublicRoadmap($slug: String!) {\n    roadmap(slug: $slug) {\n      id\n      slug\n      title\n      program\n      degree\n      graph\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n": types.PublicRoadmapDocument,
    "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n": types.SignInDocument,
    "\n  mutation CreateRoadmap($title: String!, $program: String!, $degree: String!) {\n    createRoadmap(title: $title, program: $program, degree: $degree) {\n      id\n    }\n  }\n": types.CreateRoadmapDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {\n    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {\n      rev\n      issues\n    }\n  }\n": types.SaveDraftDocument,
    "\n  mutation DiscardDraft($roadmapId: ID!) {\n    discardDraft(roadmapId: $roadmapId) {\n      rev\n    }\n  }\n": types.DiscardDraftDocument,
    "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n    }\n  }\n": types.PublishRoadmapDocument,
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
export function graphql(source: "\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      program\n      degree\n      isPublished\n    }\n  }\n"): (typeof documents)["\n  query AdminRoadmaps {\n    viewer {\n      email\n    }\n    adminRoadmaps {\n      id\n      slug\n      title\n      program\n      degree\n      isPublished\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query EditorDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      rev\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    adminRoadmaps {\n      id\n      slug\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"): (typeof documents)["\n  query PreviewDraft($id: ID!) {\n    viewer {\n      email\n    }\n    draft(roadmapId: $id) {\n      roadmapId\n      versionId\n      doc\n      title\n      program\n      degree\n      isPublished\n    }\n    registry {\n      kind\n      key\n      state\n      spec\n    }\n  }\n"];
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
export function graphql(source: "\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n"): (typeof documents)["\n  mutation SignIn($email: String!, $password: String!) {\n    signIn(email: $email, password: $password) {\n      email\n      role\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateRoadmap($title: String!, $program: String!, $degree: String!) {\n    createRoadmap(title: $title, program: $program, degree: $degree) {\n      id\n    }\n  }\n"): (typeof documents)["\n  mutation CreateRoadmap($title: String!, $program: String!, $degree: String!) {\n    createRoadmap(title: $title, program: $program, degree: $degree) {\n      id\n    }\n  }\n"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignOut {\n    signOut\n  }\n"): (typeof documents)["\n  mutation SignOut {\n    signOut\n  }\n"];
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
export function graphql(source: "\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n    }\n  }\n"): (typeof documents)["\n  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {\n    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {\n      ok\n      needsConfirm\n      issues\n      heldBack\n    }\n  }\n"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;