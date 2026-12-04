import "server-only";

import { LeadError, assertMarketingRecordId } from "@/lib/errors";
import type { MarketingCreate, MarketingWrite } from "@/lib/marketing-input";
import { prependNote } from "@/lib/marketing-notes";
import type { MarketingRelationship } from "@/lib/marketing-types";
import { shiftTorontoDate, torontoWallTime } from "@/lib/format";

function at(daysAgo: number, hours: number, minutes: number): string {
  return torontoWallTime(shiftTorontoDate(-daysAgo), hours, minutes).toISOString();
}

function blank(
  partial: Partial<MarketingRelationship> & Pick<MarketingRelationship, "id" | "organization">,
): MarketingRelationship {
  const createdTime = partial.createdTime ?? new Date().toISOString();
  const updatedAt = partial.updatedAt ?? partial.lastContactedAt ?? createdTime;
  return {
    contactName: "",
    roleTitle: "",
    relationshipType: "",
    status: "Prospect",
    phone: "",
    email: "",
    website: "",
    location: "",
    nextFollowUp: null,
    lastContactedAt: null,
    summary: "",
    notesLog: "",
    mediaOptionsReport: "",
    ...partial,
    createdTime,
    updatedAt,
  };
}

function seed(): MarketingRelationship[] {
  return [
    blank({
      id: "recMktPartner0001",
      organization: "Kingston Home Builders Association",
      contactName: "Dana Pell",
      roleTitle: "Membership director",
      relationshipType: "Community / Association",
      status: "Active Partner",
      phone: "(613) 555-0172",
      email: "dana.pell@example.com",
      website: "https://example.com/khba",
      location: "Kingston, ON",
      nextFollowUp: shiftTorontoDate(-3),
      lastContactedAt: at(21, 10, 15),
      updatedAt: at(4, 11, 30),
      summary: "Annual home show booth and member referrals for garages and custom homes.",
      notesLog: prependNote(
        prependNote("", "Agreed to share the spring home show floor plan.", new Date(at(40, 14, 0))),
        "Confirmed the booth size for the spring show.",
        new Date(at(21, 10, 15)),
      ),
      createdTime: at(40, 14, 0),
    }),
    blank({
      id: "recMktPartner0002",
      organization: "Bath Building Supply",
      contactName: "Chris Moreau",
      roleTitle: "Outside sales",
      relationshipType: "Supplier / Vendor",
      status: "In Discussion",
      phone: "(613) 555-0194",
      email: "chris.moreau@example.com",
      website: "https://example.com/bath-supply",
      location: "Bath, ON",
      nextFollowUp: shiftTorontoDate(0),
      lastContactedAt: at(6, 15, 40),
      updatedAt: at(0, 8, 15),
      summary: "Possible preferred pricing on lumber packages for Loyalist jobs.",
      notesLog: prependNote("", "Sent the package list and asked for a contractor rate.", new Date(at(6, 15, 40))),
      createdTime: at(12, 9, 0),
    }),
    blank({
      id: "recMktPartner0003",
      organization: "County Weekly",
      contactName: "Priya Shah",
      roleTitle: "Advertising",
      relationshipType: "Media / Sponsorship",
      status: "Outreach Sent",
      phone: "(613) 555-0133",
      email: "priya.shah@example.com",
      location: "Napanee, ON",
      nextFollowUp: shiftTorontoDate(4),
      lastContactedAt: at(2, 11, 5),
      updatedAt: at(2, 11, 5),
      summary: "Spring insert and a sponsored article on custom garages.",
      notesLog: prependNote("", "Emailed the media kit request.", new Date(at(2, 11, 5))),
      createdTime: at(2, 11, 5),
      mediaOptionsReport:
        "https://cursor.com/canvas/store-02b14b4a-e19b-42e6-988a-2035c04e2865/26c180c1-58c4-4d88-b389-d79e7f48f558",
    }),
    blank({
      id: "recMktPartner0004",
      organization: "Quinte Referral Group",
      contactName: "Morgan Ellis",
      roleTitle: "Realtor",
      relationshipType: "Referral Partner",
      status: "Prospect",
      phone: "(613) 555-0160",
      email: "morgan.ellis@example.com",
      location: "Loyalist Township",
      nextFollowUp: shiftTorontoDate(12),
      summary: "Introduced by a past client. Has not been contacted yet.",
      createdTime: at(1, 8, 30),
      updatedAt: at(1, 8, 30),
    }),
    blank({
      id: "recMktPartner0005",
      organization: "Loyalist Farmers' Market",
      contactName: "Helen Cho",
      roleTitle: "Market coordinator",
      relationshipType: "Local Business",
      status: "On Hold",
      location: "Bath, ON",
      summary: "Saturday booth idea is paused until the summer schedule is posted.",
      notesLog: prependNote("", "They asked us to check back when the summer dates are up.", new Date(at(30, 9, 20))),
      lastContactedAt: at(30, 9, 20),
      updatedAt: at(14, 13, 45),
      createdTime: at(30, 9, 20),
    }),
  ];
}

let state = seed();
let createdCount = 0;

function nextId(now: Date): string {
  createdCount += 1;
  const body = `${now.getTime().toString(36)}${createdCount.toString(36)}`.replace(/[^a-z0-9]/gi, "");
  return `rec${body.slice(-14).padStart(14, "0")}`;
}

function indexOf(id: string): number {
  assertMarketingRecordId(id);
  const index = state.findIndex((item) => item.id === id);
  if (index === -1) throw new LeadError("That relationship could not be found.", 404);
  return index;
}

function applyWrite(current: MarketingRelationship, input: MarketingWrite): MarketingRelationship {
  return {
    ...current,
    organization: input.organization,
    contactName: input.contactName,
    roleTitle: input.roleTitle,
    relationshipType: input.relationshipType,
    status: input.status,
    phone: input.phone,
    email: input.email,
    website: input.website,
    location: input.location,
    nextFollowUp: input.nextFollowUp,
    summary: input.summary,
  };
}

export function demoListMarketing(): MarketingRelationship[] {
  return state.map((item) => ({ ...item }));
}

export function demoGetMarketing(id: string): MarketingRelationship {
  return { ...state[indexOf(id)] };
}

export function demoCreateMarketing(input: MarketingCreate, now = new Date()): MarketingRelationship {
  const note = input.initialNote.trim();
  const created: MarketingRelationship = {
    ...applyWrite(
      {
        id: nextId(now),
        createdTime: now.toISOString(),
        updatedAt: now.toISOString(),
        organization: input.organization,
        contactName: "",
        roleTitle: "",
        relationshipType: "",
        status: "Prospect",
        phone: "",
        email: "",
        website: "",
        location: "",
        nextFollowUp: null,
        lastContactedAt: null,
        summary: "",
        notesLog: "",
        mediaOptionsReport: "",
      },
      input,
    ),
    notesLog: note ? prependNote("", note, now) : "",
    lastContactedAt: note ? now.toISOString() : null,
    updatedAt: now.toISOString(),
  };
  state = [created, ...state];
  return { ...created };
}

export function demoUpdateMarketing(id: string, input: MarketingWrite): MarketingRelationship {
  const index = indexOf(id);
  state[index] = { ...applyWrite(state[index], input), updatedAt: new Date().toISOString() };
  return { ...state[index] };
}

export function demoAddMarketingNote(id: string, text: string, now = new Date()): MarketingRelationship {
  const index = indexOf(id);
  const current = state[index];
  state[index] = {
    ...current,
    notesLog: prependNote(current.notesLog, text, now),
    lastContactedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  return { ...state[index] };
}

export function demoDeleteMarketing(id: string): void {
  const index = indexOf(id);
  state = state.filter((_, itemIndex) => itemIndex !== index);
}
