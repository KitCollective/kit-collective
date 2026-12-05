import type { ReactElement } from "react";
import { Navigate, Route, useLocation } from "react-router-dom";
import { RequireAdmin } from "./auth/RequireAdmin.js";
import { AdminShell } from "./components/AdminShell.js";
import { legacyAddress } from "./components/places.js";
import { AccountPage } from "./pages/AccountPage.js";
import { ClubDrillPage } from "./pages/ClubDrillPage.js";
import { ClubSeasonDrillPage } from "./pages/ClubSeasonDrillPage.js";
import { CollectorJerseyDrillPage } from "./pages/CollectorJerseyDrillPage.js";
import { CollectorsPage } from "./pages/CollectorsPage.js";
import { CollectorsTable } from "./pages/CollectorsTable.js";
import { CollectorUserDrillPage } from "./pages/CollectorUserDrillPage.js";
import { ConversationDrillPage } from "./pages/ConversationDrillPage.js";
import { IngestCoveragePage } from "./pages/IngestCoveragePage.js";
import { IngestJobPage } from "./pages/IngestJobPage.js";
import { IngestPage } from "./pages/IngestPage.js";
import { KitDrillPage } from "./pages/KitDrillPage.js";
import { LeagueDrillPage } from "./pages/LeagueDrillPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { MasterDataPage } from "./pages/MasterDataPage.js";
import { OfferDrillPage } from "./pages/OfferDrillPage.js";
import { PlayerDrillPage } from "./pages/PlayerDrillPage.js";
import { ReportDrillPage } from "./pages/ReportDrillPage.js";
import { ResetCompletePage } from "./pages/ResetCompletePage.js";
import { ResetRequestPage } from "./pages/ResetRequestPage.js";
import { SeasonDrillPage } from "./pages/SeasonDrillPage.js";
import { SecurityPage } from "./pages/SecurityPage.js";
import { UserJerseysTable } from "./pages/UserJerseysTable.js";
import { VerifyPage } from "./pages/VerifyPage.js";

/** An address of the old shell opens where its page now lives (ticket 41). */
function Moved({ otherwise }: { otherwise: ReactElement }) {
  const location = useLocation();
  const to = legacyAddress(location.pathname, location.search);
  return to ? <Navigate to={to} replace /> : otherwise;
}

/** Every Admin address: the places of the rail, their drill pages, and the moved old ones. */
export const adminRoutes = (
  <>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/verify" element={<VerifyPage />} />
    <Route path="/reset" element={<ResetRequestPage />} />
    <Route path="/reset/complete" element={<ResetCompletePage />} />
    <Route element={<RequireAdmin />}>
      <Route element={<AdminShell />}>
        <Route path="/" element={<Navigate to="/reports" replace />} />
        <Route path="/reports" element={<CollectorsPage key="reports" tables={["reports"]} />} />
        <Route
          path="/conversations"
          element={<CollectorsPage key="conversations" tables={["conversations"]} />}
        />
        <Route path="/collectors" element={<Moved otherwise={<CollectorsTable />} />} />
        <Route
          path="/jerseys"
          element={
            <div className="list-page">
              <UserJerseysTable />
            </div>
          }
        />
        <Route path="/offer" element={<OfferDrillPage />} />
        <Route path="/clubs" element={<MasterDataPage key="club" table="club" />} />
        <Route path="/competitions" element={<MasterDataPage key="league" table="league" />} />
        <Route path="/players" element={<MasterDataPage key="player" table="player" />} />
        <Route
          path="/vision"
          element={<CollectorsPage key="vision" tables={["vision-labels", "vision-improve"]} />}
        />
        <Route path="/ingest" element={<IngestPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/audit" element={<CollectorsPage key="audit" tables={["audit"]} />} />

        <Route path="/stamdata" element={<Moved otherwise={<Navigate to="/clubs" replace />} />} />
        <Route path="/stamdata/clubs/:clubId" element={<ClubDrillPage />} />
        <Route path="/stamdata/leagues/:leagueId" element={<LeagueDrillPage />} />
        <Route path="/stamdata/players/:playerId" element={<PlayerDrillPage />} />
        <Route path="/stamdata/seasons/:seasonId" element={<SeasonDrillPage />} />
        <Route path="/stamdata/kits/:kitId" element={<KitDrillPage />} />
        <Route path="/stamdata/club-seasons/:clubId/:seasonId" element={<ClubSeasonDrillPage />} />
        <Route path="/ingest/jobs/:jobId" element={<IngestJobPage />} />
        <Route path="/ingest/coverage/:organizationId" element={<IngestCoveragePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/collectors/offers" element={<Navigate to="/offer" replace />} />
        <Route path="/collectors/reports/:reportId" element={<ReportDrillPage />} />
        <Route
          path="/collectors/conversations/:conversationId"
          element={<ConversationDrillPage />}
        />
        <Route path="/collectors/:userId" element={<CollectorUserDrillPage />} />
        <Route
          path="/collectors/:userId/jerseys/:jerseyId"
          element={<CollectorJerseyDrillPage />}
        />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/reports" replace />} />
  </>
);
