import {
  SidebarProvider,
  SidebarTrigger,
} from "@packages/components/shadcn/sidebar";
import { useRef } from "react";
import {
  Article,
  ArticleContent,
  ArticleDisplayProvider,
  type ArticleNavigationItem,
  ArticleParagraphSeparator,
  ArticleSidebar,
} from "@/components/commons/Article/Article";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { pageTitle } from "@/seo/pageTitle";
import API, { apiNavigation } from "@/pages/document/api/API";
import DataDeletion, {
  dataDeletionNavigation,
} from "@/pages/document/data-deletion/DataDeletion";
import Overview, {
  overviewNavigation,
} from "@/pages/document/overview/Overview";
import PrivacyPolicy, {
  privacyPolicyNavigation,
} from "@/pages/document/privacy-policy/PrivacyPolicy";
import Versions, {
  type VersionsHandle,
  versionsNavigation,
} from "@/pages/document/versions/Versions";
import Website, { websiteNavigation } from "@/pages/document/website/Website";

const DocumentPage = () => {
  usePageTitle(pageTitle("Document"));

  const articleRef = useRef<HTMLElement>(null);
  const versionsRef = useRef<VersionsHandle>(null);
  const navigationItems = [
    overviewNavigation,
    websiteNavigation,
    apiNavigation,
    versionsNavigation,
    dataDeletionNavigation,
    privacyPolicyNavigation,
  ] satisfies ArticleNavigationItem[];
  return (
    <div className="h-svh min-h-0 overflow-hidden bg-canvas">
      <ArticleDisplayProvider headerLinks={[{ label: "Home", href: "/" }]}>
        <SidebarProvider className="h-full min-h-0">
          <div className="flex h-full min-h-0 w-full min-w-0">
            <ArticleSidebar
              items={navigationItems}
              scrollContainerRef={articleRef}
              onNavigate={item => versionsRef.current?.reveal(item.id)}
            />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex h-10 shrink-0 items-center px-3">
                <SidebarTrigger className="border-none bg-transparent shadow-none hover:bg-transparent" />
              </div>
              <Article scrollRef={articleRef} className="h-0 min-w-0 flex-1">
                <ArticleContent className="max-w-full md:max-w-4xl md:[--article-reading-width:var(--container-2xl)] xl:max-w-6xl xl:[--article-reading-width:var(--container-4xl)] 2xl:max-w-7xl">
                  <Overview />
                  <ArticleParagraphSeparator fullWidth />
                  <Website />
                  <ArticleParagraphSeparator fullWidth />
                  <API />
                  <ArticleParagraphSeparator fullWidth />
                  <Versions ref={versionsRef} />
                  <ArticleParagraphSeparator fullWidth />
                  <DataDeletion />
                  <ArticleParagraphSeparator fullWidth />
                  <PrivacyPolicy />
                </ArticleContent>
              </Article>
            </div>
          </div>
        </SidebarProvider>
      </ArticleDisplayProvider>
    </div>
  );
};

export default DocumentPage;
