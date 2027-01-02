import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import {
  HERO_BANNER_URL,
  SCRIMS_BANNER_URL,
  TOURNAMENT_BANNER_URL,
  LIVE_THUMB_URL,
  clampStr,
  makeSafeId,
} from './validation';
import type { CmsSection, EsportsEvent, NotificationItem, StreamBroadcast } from '../types';

export const DEFAULT_CMS: Record<string, CmsSection> = {
  hero: {
    id: 'hero',
    sectionKey: 'hero',
    title: 'Kahan Hai Gang Aaja Leaderboard Mein Top Karen',
    subtitle:
      'Official Free Fire MAX tournaments, daily competitive scrims, verified squad rankings, and live championship broadcasts powered by NAMO ORG.',
    body: 'Register your 4-player squad, track kill and placement standings in real time, and compete for top honors every week.',
    bannerUrl: HERO_BANNER_URL,
    active: true,
    updatedAt: '',
  },
  about: {
    id: 'about',
    sectionKey: 'about',
    title: 'About NAMO ORG',
    subtitle: 'Independent Competitive Esports Organization',
    body: 'NAMO ORG delivers organized daily scrims, bracketed Free Fire MAX tournaments, transparent scoring, and live broadcast production built for mobile and desktop players across India.',
    active: true,
    updatedAt: '',
  },
  contact: {
    id: 'contact',
    sectionKey: 'contact',
    title: 'Contact & Operations',
    email: 'namoesports01@gmail.com',
    contactPhone: 'Coming soon',
    body: 'Reach the operations desk for partnerships, tournament hosting, streamer onboarding, or dispute escalation.',
    active: true,
    updatedAt: '',
  },
  social: {
    id: 'social',
    sectionKey: 'social',
    title: 'Social Links',
    instagramUrl: '',
    youtubeUrl: '',
    discordUrl: '',
    twitterUrl: '',
    active: true,
    updatedAt: '',
  },
  rules: {
    id: 'rules',
    sectionKey: 'rules',
    title: 'Global Tournament Rules',
    body: '1. Every squad must register 4 main players with accurate Free Fire MAX In-Game IDs before the deadline.\n2. Emulators, scripts, hacks, and third-party exploits result in an immediate squad ban.\n3. Captains must join the lobby 10 minutes before match start. Room credentials are visible only to approved squads.\n4. Official competitive points and NAMO Premium bonus points (+3 per eligible match) are always displayed in separate columns.\n5. Decisions by the Founder Admin desk are final and logged in the public audit record.',
    active: true,
    updatedAt: '',
  },
  footer: {
    id: 'footer',
    sectionKey: 'footer',
    title: 'NAMO ORG',
    subtitle: 'Esports, Gaming & Tournament Management',
    body: '© 2026 NAMO ORG. Built for fair play, live standings, and community competition.',
    active: true,
    updatedAt: '',
  },
};

export async function logAdminAction(params: {
  action: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  details: string;
  adminEmail?: string | null;
}): Promise<void> {
  const id = makeSafeId('log');
  const payload = {
    action: clampStr(params.action, 100),
    module: clampStr(params.module, 60),
    ...(params.targetId ? { targetId: clampStr(params.targetId, 128) } : {}),
    ...(params.targetLabel ? { targetLabel: clampStr(params.targetLabel, 160) } : {}),
    details: clampStr(params.details, 800),
    adminEmail: clampStr(params.adminEmail || ADMIN_EMAIL, 160),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'activityLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${id}`);
  }
}

export async function pushNotification(params: {
  title: string;
  message: string;
  category: NotificationItem['category'];
  targetAudience: NotificationItem['targetAudience'];
  targetId?: string;
  targetRoute?: NotificationItem['targetRoute'];
  targetEventId?: string;
  scheduledFor?: string;
  createdBy: string;
}): Promise<void> {
  const id = makeSafeId('notif');
  const payload = {
    title: clampStr(params.title, 120),
    message: clampStr(params.message, 600),
    category: params.category,
    targetAudience: params.targetAudience,
    ...(params.targetId ? { targetId: clampStr(params.targetId, 128) } : {}),
    ...(params.targetRoute ? { targetRoute: params.targetRoute } : {}),
    ...(params.targetEventId ? { targetEventId: clampStr(params.targetEventId, 128) } : {}),
    ...(params.scheduledFor ? { scheduledFor: clampStr(params.scheduledFor, 40) } : {}),
    createdBy: clampStr(params.createdBy, 160),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'notifications', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function seedStarterWorkspace(adminEmail: string, adminUid: string): Promise<number> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  let count = 0;

  // CMS Sections
  for (const section of Object.values(DEFAULT_CMS)) {
    const ref = doc(db, 'cmsContent', section.sectionKey);
    const data: Record<string, unknown> = {
      sectionKey: section.sectionKey,
      active: true,
      updatedAt: now,
    };
    if (section.title !== undefined) data.title = section.title;
    if (section.subtitle !== undefined) data.subtitle = section.subtitle;
    if (section.body !== undefined) data.body = section.body;
    if (section.bannerUrl !== undefined) data.bannerUrl = section.bannerUrl;
    if (section.email !== undefined) data.email = section.email;
    if (section.contactPhone !== undefined) data.contactPhone = section.contactPhone;
    if (section.instagramUrl !== undefined) data.instagramUrl = section.instagramUrl;
    if (section.youtubeUrl !== undefined) data.youtubeUrl = section.youtubeUrl;
    if (section.discordUrl !== undefined) data.discordUrl = section.discordUrl;
    if (section.twitterUrl !== undefined) data.twitterUrl = section.twitterUrl;
    batch.set(ref, data);
    count++;
  }

  // Starter Events (1 tournament + 1 daily scrim)
  const starterEvents: Omit<EsportsEvent, 'id'>[] = [
    {
      title: 'NAMO Free Fire MAX Open Cup',
      eventType: 'tournament',
      game: 'Free Fire MAX',
      format: '4v4 Squad · Bermuda / Purgatory',
      bannerUrl: TOURNAMENT_BANNER_URL,
      prizePool: '₹10,000 Pool',
      eventDate: '2027-01-10',
      eventTime: '19:30 IST',
      registrationDeadline: '2027-01-09 22:00 IST',
      totalSlots: 48,
      filledSlots: 0,
      status: 'open',
      rules:
        'Standard Free Fire MAX points system: 1 pt per kill, Booyah 12 pts, 2nd 9 pts, 3rd 8 pts. No emulators or teaming.',
      scheduleText: 'Qualifiers: 19:30 IST · Semi-Finals: 20:30 IST · Grand Finals: 21:30 IST',
      winnersSummary: '',
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      title: 'Daily Night T3 Scrims',
      eventType: 'scrim',
      game: 'Free Fire MAX',
      format: 'Squad · 3 Matches',
      bannerUrl: SCRIMS_BANNER_URL,
      prizePool: 'Leaderboard Points',
      eventDate: '2027-01-02',
      eventTime: '21:00 IST',
      registrationDeadline: '2027-01-02 20:00 IST',
      totalSlots: 12,
      filledSlots: 0,
      status: 'open',
      rules: '12 slots daily. Punctuality mandatory. Room ID posted 10 min before match start.',
      scheduleText: 'Match 1 (Bermuda): 21:00 · Match 2 (Purgatory): 21:30 · Match 3 (Alpine): 22:00',
      winnersSummary: '',
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const eventIds = ['evt_namo_open_cup', 'evt_daily_t3_scrims'];
  starterEvents.forEach((ev, idx) => {
    batch.set(doc(db, 'events', eventIds[idx]), ev);
    count++;
  });

  // Starter Stream slot
  const starterStream: Omit<StreamBroadcast, 'id'> = {
    title: 'NAMO ORG Official Broadcast Desk',
    description: 'Live Free Fire MAX tournament finals and scrim highlights.',
    streamerName: 'NAMO Broadcast',
    streamerUid: adminUid,
    eventId: 'evt_namo_open_cup',
    status: 'upcoming',
    embedUrl: '',
    thumbnailUrl: LIVE_THUMB_URL,
    viewerCount: 0,
    isHighlight: false,
    recordingEnabled: true,
    allowReplay: true,
    createdAt: now,
    updatedAt: now,
  };
  batch.set(doc(db, 'streams', 'stream_namo_main'), starterStream);
  count++;

  // Welcome notification
  batch.set(doc(db, 'notifications', 'notif_welcome_launch'), {
    title: 'Registration Now Open!',
    message: 'NAMO Free Fire MAX Open Cup and Daily Night T3 Scrims are now accepting squad registrations.',
    category: 'registration',
    targetAudience: 'all',
    createdBy: adminEmail,
    createdAt: now,
  });
  count++;

  try {
    await batch.commit();
    await logAdminAction({
      action: 'Initialize Starter Content',
      module: 'CMS & Events',
      details: `Seeded ${count} starter documents (CMS sections, 2 events, 1 broadcast slot, 1 announcement).`,
      adminEmail,
    });
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch/seed');
  }
}

export async function approveOrUpdateRegistration(params: {
  registrationId: string;
  eventId: string;
  captainUid: string;
  teamName: string;
  newStatus: 'pending' | 'approved' | 'rejected' | 'waitlisted';
  slotNumber?: number;
  adminEmail: string;
}): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'registrations', params.registrationId), {
      status: params.newStatus,
      ...(params.slotNumber ? { slotNumber: params.slotNumber } : {}),
      updatedAt: now,
    });

    // Recompute filled slots from approved registrations for this event (bounded query)
    const regsSnap = await getDocs(
      query(
        collection(db, 'registrations'),
        where('eventId', '==', params.eventId),
        where('status', '==', 'approved'),
        limit(120)
      )
    );
    const approvedUids = Array.from(
      new Set(regsSnap.docs.map((d) => String(d.data().captainUid || '')).filter(Boolean))
    );
    await updateDoc(doc(db, 'events', params.eventId), {
      filledSlots: regsSnap.size,
      updatedAt: now,
    });

    // Sync allowedUids on eventLobby if it exists (or keep existing fields)
    const lobbySnap = await getDocs(
      query(collection(db, 'eventLobby'), where('eventId', '==', params.eventId), limit(1))
    );
    if (!lobbySnap.empty) {
      await updateDoc(doc(db, 'eventLobby', params.eventId), {
        allowedUids: approvedUids.slice(0, 120),
        updatedAt: now,
      });
    }

    if (params.newStatus === 'approved') {
      await pushNotification({
        title: 'Your Team Registration Is Approved!',
        message: `${params.teamName} has been approved${params.slotNumber ? ` for Slot #${params.slotNumber}` : ''}. Lobby details will unlock once published.`,
        category: 'registration',
        targetAudience: 'user',
        targetId: params.captainUid,
        createdBy: params.adminEmail,
      });
    }

    await logAdminAction({
      action: `Registration ${params.newStatus}`,
      module: 'Registrations',
      targetId: params.registrationId,
      targetLabel: params.teamName,
      details: `Updated status to ${params.newStatus}${params.slotNumber ? ` (Slot #${params.slotNumber})` : ''}.`,
      adminEmail: params.adminEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrations/${params.registrationId}`);
  }
}

export async function deleteEventSafe(eventId: string, title: string, adminEmail: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', eventId));
    await logAdminAction({
      action: 'Delete Event',
      module: 'Events',
      targetId: eventId,
      targetLabel: title,
      details: `Deleted event "${title}".`,
      adminEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
  }
}
