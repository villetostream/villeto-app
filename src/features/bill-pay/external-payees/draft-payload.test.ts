import { describe, expect, it } from "vitest";
import { buildDraftPayload } from "./queries";

describe("supplier draft master decisions", () => {
  it("retains the selected master when saving or updating a draft", () => {
    expect(buildDraftPayload({legalEntityId: "entity", name: " Acme ", vendorId: "master", createDistinctVendor: false})).toMatchObject({name: "Acme", vendorId: "master", createDistinctVendor: false});
  });
  it("clears a previous selected master when Finance chooses a distinct business", () => {
    const saved = {vendorId: "previous-master", createDistinctVendor: false};
    const update = buildDraftPayload({legalEntityId: "entity", vendorId: null, createDistinctVendor: true});
    expect({...saved, ...update}).toMatchObject({vendorId: null, createDistinctVendor: true});
  });
  it("clears a previous distinct-business decision when Finance selects a master", () => {
    const saved = {vendorId: null, createDistinctVendor: true};
    const update = buildDraftPayload({legalEntityId: "entity", vendorId: "chosen", createDistinctVendor: false});
    expect({...saved, ...update}).toMatchObject({vendorId: "chosen", createDistinctVendor: false});
  });
});
