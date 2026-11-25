import { writable, get } from 'svelte/store';
import { browser } from '$app/environment';
import type { User } from '@supabase/supabase-js';
import { localStoreService, type StorageData } from './storage';
import { supabase } from './supabase';

export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type Status = 'open' | 'in_progress' | 'closed';

export interface Case {
  id: string;
  caseNumber: string;
  title: string;
  description?: string;
  status: Status;
  priority: Priority;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface Activity {
  id: string;
  timestamp: string;
  action: 'create' | 'update' | 'status_change' | 'priority_change' | 'delete' | 'system';
  description: string;
  relatedCaseId?: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  relatedCaseId?: string;
  parentNoteIds?: string[];
  createdAt: string;
  updatedAt: string;
  positionX: number;
  positionY: number;
}

// Initial Data
const initialCases: Case[] = [
  {
    id: 'uuid-1',
    caseNumber: 'CASE-002',
    title: 'Investigate SvelteKit Architecture',
    description: 'Review documentation and establish foundational layout for the new intelligence terminal.',
    priority: 'high',
    status: 'in_progress',
    dueDate: '2026-10-10',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'uuid-2',
    caseNumber: 'CASE-001',
    title: 'Analyze Database Schema',
    description: 'Cross-reference expected relations in user tables with current models.',
    priority: 'medium',
    status: 'open',
    dueDate: '2026-10-12',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

const initialActivities: Activity[] = [
  { id: 'act-1', timestamp: new Date().toISOString(), action: 'system', description: 'System initialized. Authorized access granted.' },
  { id: 'act-2', timestamp: new Date().toISOString(), action: 'create', description: 'CASE-042 was created', relatedCaseId: 'uuid-1' }
];

const initialNotes: Note[] = [
  { id: 'note-1', title: 'Suspect Profiling', content: 'The bug appears to occur only on weekends. Could be related to UTC boundary crossing.', relatedCaseId: 'uuid-1', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), positionX: 100, positionY: 100 }
];

// Stores
export const isInitialized = writable<boolean>(false);
export const cases = writable<Case[]>(initialCases);
export const activities = writable<Activity[]>(initialActivities);
export const notes = writable<Note[]>(initialNotes);
export const searchQuery = writable<string>('');
export const filterStatus = writable<Status | 'all'>('all');
export const filterPriority = writable<Priority | 'all'>('all');
export const authUser = writable<User | null>(null);
export const authReady = writable(false);
export const syncError = writable<string | null>(null);
export const isSyncing = writable(false);

let activeUserId: string | null = null;
let authSubscription: { unsubscribe: () => void } | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saveQueue = Promise.resolve();
let autoSaveRegistered = false;

// Helper to log activities
function logActivity(action: Activity['action'], description: string, relatedCaseId?: string) {
  activities.update((items: Activity[]) => {
    return [{
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      action,
      description,
      relatedCaseId
    }, ...items];
  });
}

// Case Actions
export function addCase(newCase: Omit<Case, 'id' | 'caseNumber' | 'createdAt' | 'updatedAt'>) {
  cases.update((items: Case[]) => {
    const id = crypto.randomUUID();
    const maxNum = items.reduce((max: number, c: Case) => {
      const numMatch = c.caseNumber.match(/CASE-(\d+)/);
      if (numMatch) {
        return Math.max(max, parseInt(numMatch[1], 10));
      }
      return max;
    }, 0);
    const caseNumber = `CASE-${("000" + (maxNum + 1)).slice(-3)}`;
    
    logActivity('create', `Created ${caseNumber}: ${newCase.title}`, id);
    
    return [{
      ...newCase,
      id,
      caseNumber,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, ...items];
  });
}

export function updateCase(id: string, updates: Partial<Case>) {
  cases.update((items: Case[]) => {
    return items.map((c: Case) => {
      if (c.id === id) {
        const updated = { ...c, ...updates, updatedAt: new Date().toISOString() };
        
        if (updates.status && updates.status !== c.status) {
          logActivity('status_change', `Status of ${c.caseNumber} changed to ${updates.status.toUpperCase()}`, c.id);
          if (updates.status === 'closed') {
            updated.completedAt = new Date().toISOString();
          } else {
            updated.completedAt = undefined;
          }
        }
        
        if (updates.priority && updates.priority !== c.priority) {
          logActivity('priority_change', `Priority of ${c.caseNumber} escalated to ${updates.priority.toUpperCase()}`, c.id);
        }
        
        // Log generic update if it wasn't just status/priority
        if (!updates.status && !updates.priority) {
           logActivity('update', `Metadata updated for ${c.caseNumber}`, c.id);
        }

        return updated;
      }
      return c;
    });
  });
}

export function deleteCase(id: string) {
  let caseNumber = 'Unknown';
  cases.update((items: Case[]) => {
    const target = items.find((c: Case) => c.id === id);
    if (target) caseNumber = target.caseNumber;
    return items.filter((c: Case) => c.id !== id);
  });
  
  // Also delete associated notes
  notes.update((items: Note[]) => items.filter(n => n.relatedCaseId !== id));
  
  logActivity('delete', `Expunged record for ${caseNumber}`);
}

export function toggleCaseStatus(id: string) {
  cases.update((items: Case[]) => {
    return items.map((c: Case) => {
      if (c.id === id) {
        if (c.status === 'closed') {
          logActivity('status_change', `Reopened ${c.caseNumber}`, c.id);
          return { ...c, status: 'open', completedAt: undefined, updatedAt: new Date().toISOString() };
        } else {
          logActivity('status_change', `Closed ${c.caseNumber}`, c.id);
          return { ...c, status: 'closed', completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        }
      }
      return c;
    });
  });
}

// Note Actions
export function addNote(note: Omit<Note, 'id' | 'createdAt' | 'updatedAt' | 'positionX' | 'positionY'> & Partial<Pick<Note, 'positionX' | 'positionY'>>) {
  notes.update((items: Note[]) => {
    return [{
      ...note,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      positionX: note.positionX ?? (Math.random() * 200 + 50),
      positionY: note.positionY ?? (Math.random() * 200 + 50)
    }, ...items];
  });
  logActivity('create', `Added new intelligence note: ${note.title}`, note.relatedCaseId);
}

export function updateNote(id: string, updates: Partial<Note>) {
  notes.update((items: Note[]) => {
    return items.map((n: Note) => {
      if (n.id === id) {
        logActivity('update', `Updated intelligence note: ${n.title}`, n.relatedCaseId);
        return { ...n, ...updates, updatedAt: new Date().toISOString() };
      }
      return n;
    });
  });
}

export function deleteNote(id: string) {
  let noteTitle = 'Unknown';
  notes.update((items: Note[]) => {
    const n = items.find((x: Note) => x.id === id);
    if (n) noteTitle = n.title;
    return items
      .filter((x: Note) => x.id !== id)
      .map((x: Note) => ({
        ...x,
        parentNoteIds: x.parentNoteIds?.filter(parentId => parentId !== id)
      }));
  });
  logActivity('delete', `Deleted intelligence note: ${noteTitle}`);
}


function setupAutoSave() {
  if (autoSaveRegistered) return;
  autoSaveRegistered = true;
  cases.subscribe(saveState);
  activities.subscribe(saveState);
  notes.subscribe(saveState);
}

function resetUserData() {
  cases.set([]);
  activities.set([]);
  notes.set([]);
  isInitialized.set(false);
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizeLocalData(data: StorageData): StorageData {
  const caseIds = new Map(data.cases.map(item => [
    item.id,
    isUuid(item.id) ? item.id : crypto.randomUUID()
  ]));
  const noteIds = new Map(data.notes.map(item => [
    item.id,
    isUuid(item.id) ? item.id : crypto.randomUUID()
  ]));
  const activityIds = new Map(data.activities.map(item => [
    item.id,
    isUuid(item.id) ? item.id : crypto.randomUUID()
  ]));

  return {
    cases: data.cases.map(item => ({ ...item, id: caseIds.get(item.id)! })),
    activities: data.activities.map(item => ({
      ...item,
      id: activityIds.get(item.id)!,
      relatedCaseId: item.relatedCaseId
        ? caseIds.get(item.relatedCaseId)
        : undefined
    })),
    notes: data.notes.map(item => ({
      ...item,
      id: noteIds.get(item.id)!,
      relatedCaseId: item.relatedCaseId
        ? caseIds.get(item.relatedCaseId)
        : undefined,
      parentNoteIds: item.parentNoteIds
        ?.map(id => noteIds.get(id))
        .filter((id): id is string => Boolean(id))
    }))
  };
}

function applyUserData(data: StorageData) {
  cases.set(data.cases);
  activities.set(data.activities);
  notes.set(data.notes);
}

async function loadUserData(userId: string) {
  if (!supabase) return;
  isInitialized.set(false);
  syncError.set(null);

  const [caseResult, activityResult, noteResult] = await Promise.all([
    supabase.from('cases').select('*').order('created_at', { ascending: false }),
    supabase.from('activities').select('*').order('occurred_at', { ascending: false }),
    supabase.from('notes').select('*').order('created_at', { ascending: false })
  ]);
  if (caseResult.error) throw caseResult.error;
  if (activityResult.error) throw activityResult.error;
  if (noteResult.error) throw noteResult.error;

  let data: StorageData = {
    cases: caseResult.data.map(row => ({
      id: row.id,
      caseNumber: row.case_number,
      title: row.title,
      description: row.description ?? undefined,
      status: row.status,
      priority: row.priority,
      dueDate: row.due_date ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at ?? undefined
    })),
    activities: activityResult.data.map(row => ({
      id: row.id,
      timestamp: row.occurred_at,
      action: row.action,
      description: row.description,
      relatedCaseId: row.related_case_id ?? undefined
    })),
    notes: noteResult.data.map(row => ({
      id: row.id,
      title: row.title,
      content: row.content,
      relatedCaseId: row.related_case_id ?? undefined,
      parentNoteIds: row.parent_note_ids ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      positionX: row.position_x,
      positionY: row.position_y
    }))
  };

  if (!data.cases.length && !data.activities.length && !data.notes.length) {
    const localData = localStoreService.loadData();
    if (localData && (localData.cases.length || localData.activities.length || localData.notes.length)) {
      data = normalizeLocalData(localData);
      const { error } = await supabase.rpc('save_casefile_state', {
        p_cases: data.cases,
        p_activities: data.activities,
        p_notes: data.notes
      });
      if (error) throw error;
      if (activeUserId === userId) localStoreService.clearData();
    }
  }

  if (activeUserId !== userId) return;
  applyUserData(data);
  isInitialized.set(true);
  setupAutoSave();
}

async function handleAuthChange(user: User | null) {
  if (!user) {
    activeUserId = null;
    authUser.set(null);
    resetUserData();
    authReady.set(true);
    syncError.set(null);
    return;
  }

  if (activeUserId === user.id && get(isInitialized)) return;
  activeUserId = user.id;
  authUser.set(user);

  try {
    await loadUserData(user.id);
  } catch (error) {
    console.error('Failed to load account data:', error);
    syncError.set(`Could not load your account data: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    authReady.set(true);
  }
}

// Storage Initialization
export function initializeStore() {
  if (!browser) return;

  if (!supabase) {
    const savedData = localStoreService.loadData();
    if (savedData) applyUserData(savedData);
    authReady.set(true);
    isInitialized.set(true);
    setupAutoSave();
    return;
  }

  if (authSubscription) return;
  authSubscription = supabase.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      void handleAuthChange(session?.user ?? null);
    }, 0);
  }).data.subscription;
}

export async function reloadUserData() {
  if (!activeUserId) return;
  try {
    await loadUserData(activeUserId);
  } catch (error) {
    console.error('Failed to reload account data:', error);
    syncError.set(`Could not load your account data: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
}

export async function signOut() {
  if (!supabase) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }
  if (activeUserId && get(isInitialized)) {
    await enqueueSnapshot(activeUserId, getCurrentData());
    const error = get(syncError);
    if (error) throw new Error(error);
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

function getCurrentData(): StorageData {
  return {
    cases: get(cases),
    activities: get(activities),
    notes: get(notes)
  };
}

function enqueueSnapshot(userId: string, data: StorageData) {
  const client = supabase;
  if (!client) return Promise.resolve();

  saveQueue = saveQueue.then(async () => {
    if (activeUserId !== userId) return;
    isSyncing.set(true);
    try {
      const { error } = await client.rpc('save_casefile_state', {
        p_cases: data.cases,
        p_activities: data.activities,
        p_notes: data.notes
      });
      if (error) throw error;
      syncError.set(null);
    } finally {
      isSyncing.set(false);
    }
  }).catch(error => {
    console.error('Failed to sync account data:', error);
    syncError.set(`Could not save your changes: ${error instanceof Error ? error.message : String(error)}`);
  });
  return saveQueue;
}

function saveState() {
  if (!browser || !get(isInitialized)) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    if (!get(isInitialized)) return;
    const data = getCurrentData();

    if (!supabase || !activeUserId) {
      localStoreService.saveData(data);
      return;
    }

    void enqueueSnapshot(activeUserId, data);
  }, 300);
}

export function clearAllData() {
  if (!browser) return;
  const emptyData = { cases: [], activities: [], notes: [] };
  if (!supabase || !activeUserId) localStoreService.saveData(emptyData);
  syncError.set(null);
  applyUserData(emptyData);
}
