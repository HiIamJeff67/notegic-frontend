# Icon map

Look up the meaning before choosing the glyph. Reuse an existing semantic icon
or component; introduce a new glyph only when none fits, and register it here
in the same change. This map complements [Icons and Images](03-icons-and-images.md).

Markdown is the source of truth for human/agent discovery, not a runtime registry.
It keeps meaning, aliases, exceptions and source links together without adding
a wrapper, dependency, dynamic icon loader or a second component map. Import
the actual component directly; keep entity aliases in [WorkspaceEntityIcons].

## How to choose and maintain an icon

1. Search this document by entity or action. Entity identity takes precedence:
   a Routine uses `RoutineIcon`, not an arbitrary clock or workflow glyph.
2. Reuse the existing import/component and the nearest control's sizing,
   semantic colors and accessible-name pattern. Same meaning means same glyph
   across navigation, menus, lists, empty states and pickers. Different meanings
   can share a glyph when the existing context already makes them clear.
3. If the meaning exists but the context needs a deliberate variation, record
   that context rather than silently assigning another entity identity.
4. If nothing fits, choose from the installed `lucide-react` first. Record the
   meaning, exact export, source/first consumer and scope in this map. Custom
   domain or brand SVGs belong in `components/icons/` under the existing rules.
   Do not create an icon wrapper merely to rename a general action.
5. Update this map with additions, replacements and removals. Check imports,
   re-exports, local aliases, custom components and inline SVG, not only JSX
   names. Keep legacy aliases searchable; do not mass-rename working imports.

A new icon component or helper still has to pass
[Value of a new abstraction](05-helpers-and-abstractions.md#value-of-a-new-abstraction).
Register the glyph here. Do not add an icon registry, a name-mapping wrapper,
or a new icon framework. Confirm a new pattern with the repository owner
before writing it.

For a rescan, start with:

```sh
rg -n 'lucide-react|components/icons|<svg' apps shared scripts --glob '*.{ts,tsx,js,jsx}'
```

Follow multiline import/export declarations and check [SupportedIcon], brand
assets and the non-library entries below. Library-internal artwork, chart/PDF
content, user uploads and prose emoji are not separate reusable application icons.

## Shared action choices

| Meaning | Reuse | Boundary |
| --- | --- | --- |
| Edit / open Inspector | `SquarePen` | Dashboard, graph nodes/edges, tables, menus and inline/template editing. Do not recreate its SVG. |
| Rename | `Pencil` | Existing object-name editing. PDF `PencilIcon` is a drawing tool, not the edit/Inspector action. |
| Document navigation | `BookOpenIcon` | Home, app sidebar, viewer/editor guide links and document navigation/fallback entries. |
| Refresh / retry | `RefreshCw` / `RefreshCwIcon` | Material reload, pending graph sync and browser permission checks. Reset remains `RotateCcwIcon`. |
| Routine and record filters | `ListFilter` | Status, purpose and date-range controls; [RecordFilters], [RoutineTable], [RoutineTaskTable]. |
| Routine and record sort order | `ArrowDownUp` | Sorting field and direction; [RoutineSearchOrder]. |
| Realign dependency graph | `Workflow` | Whole Routine task graph realignment; [GraphToolbar]. |
| Routine activation state | `Power` / `PowerOff` | Active / inactive Routine toggle in [GraphToolbar]; not execution or task status. |
| Local recovery eligibility | `ShieldCheckIcon` | Safety/preflight inspection in [LocalDBRecoveryCover]; advisory, not proof that local data can be discarded. |
| Local database rebuild | `RotateCcwIcon` | Explicit destructive local reset in [LocalDBRecoveryCover]; Retry remains `RefreshCwIcon`. |
| Copy to clipboard / duplicate | `CopyIcon` / `Copy` | Preferences, API keys, code and existing duplicate actions. A successful-copy `CheckIcon` is state feedback. |
| Undo / redo editor history | `Undo2` / `Redo2` | Block pack editor function bar ([BlockPackHeader]). Graph and PDF Reset keeps `RotateCcwIcon`. |
| Show object details | `Info` | Last button of the Desktop function bar ([DesktopBlockPackHeader], [DesktopMaterialViewerFrame], [DesktopGraphToolbar]); replaces the title dropdown there. Shares the glyph with informational toasts and About. |
| Split pane | `Columns2` | Planned Desktop tab-strip action in the [multi-pane design]; not imported yet. |
| Home tab | `House` | Desktop Home page tab ([WindowTabStrip]). Document navigation stays `BookOpenIcon`. |

## Canonical workspace entities

Import these names from `@packages/components/icons/WorkspaceEntityIcons`. The source
table below inventories raw Lucide names too; it does not override these aliases.

| Meaning | Use | Implementation | Scope / variation |
| --- | --- | --- | --- |
| Root shelf | `RootShelfIcon` | Custom `ShelfCaseIcon` | Sidebar rows disclose with a chevron. The Shelves group label keeps this glyph. |
| Sub shelf | `SubShelfIcon` | Custom `ShelfIcon` | `FolderPlus` means create, not identity. |
| Material | `MaterialIcon` | Lucide `FileTextIcon` | File/document identity in workspace contexts. |
| Block pack | `BlockPackIcon` | Lucide `PackageIcon` | `PackagePlus` is an add-items action/group. |
| Station | `StationIcon` | Custom `TrainStationIcon` | User-selected emoji may replace the row icon; retain this fallback. |
| Routine | `RoutineIcon` | Lucide `ClipboardClockIcon` | Use across navigation, lists, menus, Trash and linked objects. |
| Routine task identity | `RoutineTaskIcon` | Lucide `ClipboardListIcon` | Generic task references without a specific kind. |
| Routine task kind: Start | `RoutineTaskStartIcon` | Lucide `GitFork` | Reserved for Routine task Start entry/branching; first consumer [GraphToolbar]. Do not reuse for general Git, media, navigation or add actions. |
| Routine task kind: Action | `RoutineTaskActionIcon` | Lucide `SquareFunction` | Reserved for Routine task Action operations; first consumer [GraphToolbar]. Do not reuse for generic functions, code, calculators or other task systems. |
| Routine tag | `RoutineTagIcon` | Lucide `TagIcon` | `Tags` remains the existing multi-tag filter glyph. |

The graph Start is a circular node with its title outside and green/gray active
state, owned by [RoutineTaskGraphNode]. Do not substitute the radio-menu
`CircleIcon` or video `Play` glyph for this node. Execution status dots are owned
by [RoutineTaskStatusDot], not a new Lucide status map.

## Lucide inventory

Audit: 2026-11-03, current `apps/`, `packages/` and `scripts/` TypeScript/JavaScript
imports and re-exports (excluding tests). There are **137 referenced export names / 112 distinct
glyphs**, including the entity re-exports above. Names in one row resolve to the
same component in the installed package; this is not a rule that unrelated
actions must share one icon. Recheck aliases when updating the dependency.
The source column gives a representative existing consumer, not every call site.

| Existing export name(s) | Meaning / existing context | Source |
| --- | --- | --- |
| `Activity` | Execution activity / records | [RoutineRecordTable] |
| `AlertCircleIcon`, `CircleAlertIcon` | Important notification / alert | [NotificationPopover], [NotificationDialog] |
| `AlertTriangleIcon`, `TriangleAlert` | Warning notification / toast | [NotificationPopover], [Toaster] |
| `ArrowDownUp` | Routine and record sorting field / direction | [RoutineSearchOrder] |
| `AppWindowIcon` | Browser permission settings | [PreferencesPage], [AppCommandItem] |
| `ArchiveRestoreIcon` | Restore deleted workspace data | [TrashPage] |
| `BellIcon` | Notifications, including preference reminders | [NotificationPopover], [PreferencesPage], [AppCommandItem] |
| `BlocksIcon` | Block content-unit identity in API reference | [API]; not a Block pack identity substitute |
| `BookOpenIcon` | Document navigation and the Website guide tab | [HomePage], [AppSidebar], [ArticleNavigation], [ArticleCommand], [Website] |
| `Bookmark` | Pin/unpin Routine presentation | [RoutineTable], [RoutineMenu] |
| `Braces` | JSON code format | [CodeExamplePanel] |
| `CalendarClock` | Routine time-rail schedule | [TimeRails] |
| `CalendarDays`, `CalendarDaysIcon` | Calendar view / date field | [TimeRails], [CalendarBlockSpec], [BlockSuggestionMenu] |
| `CalendarIcon` | Date picker / profile date | [DatePicker], [ProfileTab] |
| `ChartNoAxesCombined` | Routine analytics / chart view | [RoutineCharts], [RoutineScopeBar] |
| `Check`, `CheckIcon` | Selected, completed, copied or confirmed | [Checkbox], [DropdownMenu], [SupportedIconTable], [CodeBlock] |
| `CheckCircle2`, `CheckCircle2Icon`, `CircleCheck` | Success / completed guide step | [GuideWidget], [VersionCard], [Toaster] |
| `ChevronDown`, `ChevronDownIcon` | Expand / dropdown / next field; native open-state rotation for recovery Export | [Select], [GuideWidget], [LocalDBRecoveryCover] |
| `ChevronLeft`, `ChevronLeftIcon` | Previous / previous month / PDF page / Desktop tab back | [GuideWidget], [Calendar], [MaterialPDFViewer], [WindowTitleBar] |
| `ChevronRight`, `ChevronRightIcon` | Next / submenu / breadcrumb / PDF page / Desktop tab forward | [ContextMenu], [ItemPath], [MaterialPDFViewer], [WindowTitleBar] |
| `ChevronUpIcon` | Collapse / previous field | [VersionCard], [CreateRoutineTaskDialog] |
| `ChevronsRightLeftIcon` | Reduce dashboard width | [DashboardPage] |
| `ChevronsUpDownIcon` | Combobox / timezone selection | [TimezoneSelector] |
| `Circle`, `CircleIcon` | Radio-menu selection marker | [ContextMenu] |
| `CircleDotIcon` | Incomplete version-card task | [VersionCard] |
| `CircleHelpIcon` | Help navigation | [ArticleNavigation] |
| `ClipboardClockIcon` | Routine base glyph; use `RoutineIcon` | [WorkspaceEntityIcons] |
| `ClipboardListIcon` | Routine task base glyph; consume as `RoutineTaskIcon` | [WorkspaceEntityIcons], [RoutineMenu] |
| `ClockIcon` | Time picker | [TimePicker] |
| `Code2Icon` | Developer/document command | [ArticleCommand] |
| `Copy`, `CopyIcon` | Copy / duplicate | [AboutTab], [CodeBlock], [RoutineTaskMenu] |
| `Crown` | Ownership | [RootShelfMenu], [StationMenu] |
| `DatabaseIcon` | Plan storage/resources | [UpgradeTab] |
| `Download`, `DownloadIcon` | Download / export | [GraphToolbar], [MaterialPDFViewer], [LocalDBRecoveryCover] |
| `EllipsisVerticalIcon` | Overflow / more actions / Desktop tab actions | [BlockSideMenu], [Extendable], [WindowTabStrip]; graph nodes use their context menu instead |
| `EraserIcon` | Erase PDF annotation | [MaterialPDFViewer] |
| `ExternalLink`, `ExternalLinkIcon` | Open externally / open linked item / view in overview | [MaterialMenu], [PrivacyPolicySections], [DocumentPrivacyPolicy], [StationMenu], [RoutineMenu], [DesktopAppSidebar], [AppCommandItem] |
| `Eye` | View execution details | [RoutineRecordTable] |
| `FileCode2`, `FileCode2Icon` | Source/code content / API reference | [CodeExamplePanel], [API] |
| `FilePlus` | Import material content | [MaterialViewerFrame] |
| `FileTextIcon` | Material base glyph; consume as `MaterialIcon` | [WorkspaceEntityIcons] |
| `FolderPlus` | Create sub shelf | [RootShelfMenu], [SubShelfMenu] |
| `Form` | Block pack template/form editing | [PatternToggleButton] |
| `GaugeIcon` | Plan usage/limits | [UpgradeTab] |
| `GitBranchIcon` | Versions / API-reference section | [Versions], [API] |
| `Globe2`, `Globe2Icon` | Web / HTTP / API context | [CodeExamplePanel], [API] |
| `GripHorizontalIcon` | Web app command trigger and Article command trigger; horizontal six-dot grip, not a drag handle | [AppCommand], [ArticleCommand] |
| `GripVertical`, `GripVerticalIcon` | Drag / reorder / resize handle | [BlockSideMenu], [Resizable], [TodoWidget], [PrivacyTab] |
| `HardDriveIcon` | Local storage preferences | [PreferencesContent], [PreferencesPage], [AppCommandItem] |
| `HeartIcon` | Support / upgrade page | [UpgradeTab], [AccountSettingsPage], [AppCommandItem] |
| `GitFork` | Routine task Start kind; consume as `RoutineTaskStartIcon`, reserved scope above | [WorkspaceEntityIcons], [GraphToolbar] |
| `HighlighterIcon` | Highlight PDF content | [MaterialPDFViewer] |
| `House` | Desktop Home page tab | [WindowTabStrip] |
| `HistoryIcon` | Execution history | [RoutineMenu], [RoutineTaskRecordTable], [AppCommandItem] |
| `IdCardIcon` | Account identity, plan, and status | [AccountSettingsPage], [AppCommandItem] |
| `Import` | Import Block pack content | [BlockPackHeader] |
| `Info`, `InfoIcon` | Informational toast, About settings and Desktop object details | [Toaster], [NotificationPopover], [PreferencesPage], [AppCommandItem], [DesktopBlockPackHeader] |
| `KeyRoundIcon` | API key documentation and key management | [APIKey], [AccountSettingsPage], [AppCommandItem] |
| `LayoutDashboardIcon` | Dashboard navigation and dashboard preferences | [AppSidebar], [PreferencesPage], [AppCommandItem] |
| `LibraryIcon` | Document Overview tab | [Overview] |
| `Link2Icon` | Account bindings for backup contacts and external accounts | [AccountSettingsPage], [AppCommandItem] |
| `LinkIcon` | Todo linked item | [TodoWidget] |
| `LogIn` | Sign in when the desktop window has no session | [DesktopAppSidebar] |
| `UserRoundPlus` | Create an account from the desktop window | [DesktopAppSidebar] |
| `ListFilter` | Routine and record filter controls | [RecordFilters], [RoutineTable], [RoutineTaskTable] |
| `Loader2Icon`, `LoaderCircle`, `LoaderCircleIcon` | Loading / pending work | [Spinner], [RoutineMenu], [HomePage] |
| `LogOut`, `LogOutIcon` | Sign out / leave shared resource | [AppSidebar], [StationMenu], [RootShelfMenu] |
| `MailIcon` | Contact/email navigation | [ArticleNavigation] |
| `Map` | Graph minimap control (local alias `MapIcon`) | [GraphCanvas] |
| `Maximize2Icon` | Expand settings view | [AccountSettingsPage] |
| `MessageSquareWarningIcon` | Feedback navigation / recovery report | [AppSidebar], [LocalDBRecoveryCover], [AppCommandItem], [PreferencesPage] |
| `MinusIcon` | Zoom out | [MaterialPDFViewer] |
| `MoreHorizontal` | Collapsed breadcrumb items | [Breadcrumb] |
| `MousePointer` | PDF selection tool | [MaterialPDFViewer] |
| `NewspaperIcon` | News notification | [NotificationPopover] |
| `OctagonX` | Error toast | [Toaster] |
| `PackageIcon` | Block pack base glyph; use `BlockPackIcon` | [WorkspaceEntityIcons] |
| `PackagePlus` | Add-items menu group | [RoutineMenu], [SubShelfMenu] |
| `PaletteIcon` | Appearance settings and color selection | [PreferencesPage], [ColorSelector], [AppCommandItem] |
| `PanelLeftIcon` | Toggle sidebar | [Sidebar], [WindowTitleBar] |
| `PanelRightOpenIcon` | Open settings in side panel | [AccountSettingsPage] |
| `Pencil`, `PencilIcon` | Rename / PDF drawing tool | [RootShelfMenu], [RoutineMenu], [MaterialPDFViewer], [AppCommandItem] |
| `PenLineIcon` | Editor preferences | [PreferencesPage], [AppCommandItem] |
| `Plus`, `PlusIcon` | Add / create / PDF zoom in | [GraphToolbar], [MaterialPDFViewer], [DesktopMultiPageDesign] |
| `Power` | Active Routine toggle state | [GraphToolbar] |
| `PowerOff` | Inactive Routine toggle state | [GraphToolbar] |
| `Redo2` | Redo editor history | [BlockPackHeader] |
| `RefreshCw`, `RefreshCwIcon` | Refresh / retry / browser permission check | [MaterialViewerFrame], [BrowserPermissionsTab], [LocalDBRecoveryCover] |
| `RotateCcwIcon` | Reset preferences / PDF zoom / destructive local database rebuild | [AboutTab], [MaterialPDFViewer], [LocalDBRecoveryCover] |
| `SaveIcon` | Save changes / submit graph layout | [MaterialPDFViewer], [GraphToolbar] |
| `SearchIcon` | Search / command / filter; Desktop app command trigger | [SupportedIconTable], [Command], [WindowTitleBar], [DesktopHomePage] |
| `SettingsIcon` | Settings navigation | [AppSidebar] |
| `ShieldCheckIcon` | Security / authenticated API context / local rebuild eligibility check | [UpgradeTab], [API], [LocalDBRecoveryCover], [AccountSettingsPage], [AppCommandItem] |
| `ShieldIcon` | Privacy documentation and privacy settings | [PrivacyPolicy], [PreferencesPage], [AppCommandItem] |
| `SlidersHorizontalIcon` | Preferences navigation | [AppSidebar], [AppCommandItem] |
| `SmilePlusIcon` | Choose a user emoji | [SupportedIconTable] |
| `SquareDotIcon` | Root shelf has changed indicator | [RootShelfMenu] |
| `SquareFunction` | Routine task Action kind; consume as `RoutineTaskActionIcon`, reserved scope above | [WorkspaceEntityIcons], [GraphToolbar] |
| `SquarePen` | Edit / open Inspector | [DashboardPage], [RoutineTaskGraphNode], [RoutineTable], [RoutineTaskMenu], [Editable], [TemplatePatternEditor], [AppCommandItem] |
| `TagIcon` | Routine tag base glyph; consume as `RoutineTagIcon` | [WorkspaceEntityIcons] |
| `Tags` | Multi-tag Routine filter | [RoutineScopeBar] |
| `Terminal` | Shell code format | [CodeExamplePanel] |
| `Trash2`, `Trash2Icon` | Delete / remove / Trash navigation and data deletion documentation | [RoutineTaskGraphNode], [TrashPage], [AppCommandItem], [DataDeletion] |
| `TypeIcon` | PDF text annotation | [MaterialPDFViewer] |
| `Undo2` | Undo editor history | [BlockPackHeader] |
| `UserPenIcon` | Account changes | [AccountSettingsPage], [AppCommandItem] |
| `UserPlusIcon` | Add/invite participant | [ParticipantsDropdown], [ShelfSharingDialog] |
| `UserRoundIcon` | Account navigation and personal profile | [AppSidebar], [AppCommandItem], [AccountSettingsPage] |
| `UsersIcon` | Participants / collaboration | [ParticipantsDropdown] |
| `Workflow` | Open / realign dependency graph | [RoutineMenu], [GraphToolbar], [AppCommandItem]; not Routine identity |
| `WrenchIcon` | Dashboard configuration | [DashboardPage] |
| `X`, `XIcon` | Close / dismiss / clear / close a Desktop tab | [Closeable], [GraphCanvas], [Dialog], [Toast], [WindowTabStrip] |

Inventory is not automatic approval to repurpose an icon or add a control.

## Custom components and wrappers

The web `components/icons/` files listed here are the app-specific wrappers
that remain beside that folder (14 components, including the six OAuth
exports). `ShelfCaseIcon`, `ShelfIcon`, `TrainStationIcon`, `AvatarIcon`, and
the entity aliases live in `packages/ui/icons`. Reuse the canonical entity
alias instead of its underlying custom file.

| Export / component | Meaning and current use | Source / status |
| --- | --- | --- |
| `AvatarIcon` | User avatar with initial fallback on the profile settings tab (both sidebars use the shadcn `Avatar`) | [AvatarIcon]; image wrapper, not a Lucide glyph |
| `LanguageIcon` | Home language menu | [LanguageIcon] |
| `NoteIcon` | Home note/brand illustration | [NoteIcon] |
| `OAuthGoogleIcon` | Google sign-in provider | [OAuthIcon], [AuthPanel] |
| `OAuthAppleIcon` | Apple sign-in provider | [OAuthIcon], [AuthPanel] |
| `OAuthDiscordIcon` | Discord sign-in provider, Discord mark | [OAuthIcon], [AuthPanel] |
| `OAuthGithubIcon` | GitHub sign-in provider, GitHub mark; preserve existing export spelling | [OAuthIcon], [AuthPanel] |
| `OAuthMicrosoftIcon` | Microsoft sign-in provider, Microsoft four-square mark | [OAuthIcon], [AuthPanel] |
| `OAuthXIcon` | X sign-in provider, X mark | [OAuthIcon], [AuthPanel] |
| `PublicAvatarImage` | Shared/public avatar image; sharing/participants | [PublicAvatarImage]; image wrapper, not a glyph |
| `ShelfCaseIcon` | Root shelf custom base glyph | [ShelfCaseIcon]; consume as `RootShelfIcon` |
| `ShelfIcon` | Sub shelf custom base glyph | [ShelfIcon]; consume as `SubShelfIcon` |
| `ThemeIcon` (named) | Home theme menu | [ThemeIcon] |
| `TrainStationIcon` | Station custom base glyph | [TrainStationIcon]; consume as `StationIcon` |

The unused `ColorPaletteIcon`, `EmptyShelfIcon`, `MenuIcon`, `MoonIcon`,
`SunIcon`, `WideBookmarkIcon` and `NotegicIcon` components were removed after
checking source imports/re-exports. The duplicate custom `EditIcon` was replaced
by Lucide `SquarePen` and removed too. Brand image files remain intact; the
retained domain, state and OAuth components are not generic Lucide replacements.

## User-selectable emoji

[SupportedIcon] is the authoritative persisted enum; [SupportedIconTable] renders
its values for custom object icons. These are user content, not replacements
for application entity fallbacks. Do not persist arbitrary Lucide export names
in this enum or expand the backend/shared contract through a documentation edit.

| Enum member | Value | Enum member | Value | Enum member | Value |
| --- | --- | --- | --- | --- | --- |
| `GrinningFace` | 😀 | `SmilingFaceWithSmilingEyes` | 😊 | `RedHeart` | ❤️ |
| `Fire` | 🔥 | `Star` | ⭐ | `Books` | 📚 |
| `Notebook` | 📓 | `PencilPaper` | 📝 | `Lightbulb` | 💡 |
| `Rocket` | 🚀 | `CheckMark` | ✅ | `Pin` | 📌 |
| `FolderOpen` | 📂 | `Calendar` | 📅 | `Clock` | ⏰ |

## Inline symbols, brand assets and non-icon SVG

These existing exceptions are recorded so a scan does not mistake them for a
missing reusable glyph. Do not extract renderer SVGs into an icon library.

| Meaning / asset | Owner / source | Reuse boundary |
| --- | --- | --- |
| Branded animated loading mark | [LoadingIndicator] | Use the existing cover/indicator; its inline paths are not a generic spinner. |
| Dashboard expand-width arrows | [DashboardPage] | Existing inline action glyph paired with `ChevronsRightLeftIcon`; no separate exported component. |
| Circular progress ring | [Ring] | SVG progress renderer, not a control icon. |
| Analog clock face/hands | [ClockWidget] | Widget illustration, not the `ClockIcon` used for time selection. |
| Chart canvas | [ChartFrame] | Data visualization renderer, not an icon asset. |
| Start circle and execution status dots | [RoutineTaskGraphNode], [RoutineTaskStatusDot] | CSS/domain state visuals; preserve their existing behavior and semantics. |
| Article/navigation logo | [Web logo](../../packages/assets/logo/transparent-background.svg), [Desktop logo](../../packages/assets/logo/desktop/transparent-background.svg), [ArticleNavigation] | Brand identity, not an entity icon. |
| Common brand logo | [common.svg](../../packages/assets/logo/common.svg), [common.png](../../packages/assets/logo/common.png) | Retained brand assets; removing the unused wrapper does not remove these files. |
| Other brand artwork | [unzoom.png](../../packages/assets/logo/unzoom.png), [header-image.png](../../packages/assets/logo/header-image.png) | Existing artwork, not general-purpose control glyphs. |
| Browser favicon | [public/favicon.ico](../../apps/web/public/favicon.ico), [root route](../../apps/web/src/routes/__root.tsx) | Root document's public favicon. |
| Favicon/application variants | [asset directory](../../packages/assets/logo/) | `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png`, `site.webmanifest`; inventory does not imply every variant is currently linked. |

## Verification and change scope

The initial audit compared every direct Lucide import/re-export against this
inventory, checked installed-component identity for alias groups, enumerated
custom icon exports, checked all 15 emoji members and located every JSX `svg`
owner in application/shared sources. Known inline exceptions remain documented.
The follow-up consolidation implements the shared action choices above, routes
entity consumers through their existing aliases and removes seven obsolete
custom components without changing events, routing, storage or API contracts.
When changing icons, inspect actual usage as well as imports: a source import
can exist without proving that its control is currently visible.

Run `npm run test:unit -- apps/web/test/integration/iconConventions.test.ts` for
the local regression check. It verifies canonical component identities, action
imports/usages, entity-alias boundaries, exact active Lucide inventory and
installed aliases, custom-source coverage, local links and removed wrappers.
It is a source/contract check, not browser or deployment evidence.

Consolidation verification (2026-10-19): the 22 icon checks, full Jest suite
(52 suites / 311 tests), typecheck, formatting, lint and diff checks passed.
The existing Document-navigation, graph-node and dependency-edge browser cases
also passed with the new glyph assertions. The first default parallel run
timed out during page/fixture startup; a local `--workers=1 --timeout=90000`
rerun passed all three cases, each in 7–15 seconds. No repository timeout or CI
configuration changed. Browser storage was isolated; no user data, brand
assets or Docker services were removed. No commit or push was performed.

[WorkspaceEntityIcons]: ../../packages/ui/icons/WorkspaceEntityIcons.ts
[multi-pane design]: ../designs/ui/notegic-desktop-multi-pages/Screens
[RoutineTaskGraphNode]: ../../apps/web/src/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskGraphNode.tsx
[RoutineTaskStatusDot]: ../../packages/ui/commons/RoutineTaskStatusDot/RoutineTaskStatusDot.tsx
[SupportedIcon]: ../../packages/api/interfaces/enums/supportedIcon.enum.ts
[RoutineRecordTable]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineRecordTable/RoutineRecordTable.tsx
[NotificationPopover]: ../../apps/web/src/components/popovers/NotificationPopover.tsx
[NotificationDialog]: ../../apps/web/src/components/dialogs/NotificationDialog.tsx
[Toaster]: ../../packages/ui/shadcn/toaster.tsx
[Toast]: ../../packages/ui/shadcn/toast.tsx
[API]: ../../apps/web/src/pages/document/api/API.tsx
[Overview]: ../../apps/web/src/pages/document/overview/Overview.tsx
[Website]: ../../apps/web/src/pages/document/website/Website.tsx
[ArticleNavigation]: ../../apps/web/src/components/commons/Article/ArticleNavigation.tsx
[HomePage]: ../../apps/web/src/pages/home/HomePage.tsx
[RoutineTable]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineTable/RoutineTable.tsx
[RoutineMenu]: ../../apps/web/src/components/menus/RoutineMenu/RoutineMenuItem.tsx
[CodeExamplePanel]: ../../apps/web/src/components/panels/CodeExamplePanel/CodeExamplePanel.tsx
[CodeBlock]: ../../packages/ui/shadcn/code-block.tsx
[TimeRails]: ../../apps/web/src/components/core/RoutineOverviewer/TimeRails/TimeRails.tsx
[CalendarBlockSpec]: ../../packages/lib/blockpack/specs/calendar.spec.tsx
[BlockSuggestionMenu]: ../../apps/web/src/components/core/BlockPackEditor/SuggestionMenu.tsx
[DatePicker]: ../../packages/ui/commons/DatePicker/DatePicker.tsx
[ProfileTab]: ../../apps/web/src/pages/app/setting/account/tabs/ProfileTab.tsx
[RoutineCharts]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineCharts/RoutineCharts.tsx
[RoutineScopeBar]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineScopeBar/RoutineScopeBar.tsx
[Checkbox]: ../../packages/ui/shadcn/checkbox.tsx
[SupportedIconTable]: ../../packages/ui/commons/SupportedIconTable/SupportedIconTable.tsx
[GuideWidget]: ../../apps/web/src/components/widgets/guide/GuideWidget.tsx
[VersionCard]: ../../apps/web/src/components/commons/VersionCard/VersionCard.tsx
[Select]: ../../packages/ui/shadcn/select.tsx
[Calendar]: ../../packages/ui/shadcn/calendar.tsx
[ContextMenu]: ../../packages/ui/shadcn/context-menu.tsx
[ItemPath]: ../../packages/ui/paths/ItemPath/ItemPath.tsx
[CreateRoutineTaskDialog]: ../../packages/ui/dialogs/CreateRoutineTaskDialog/CreateRoutineTaskDialog.tsx
[DashboardPage]: ../../apps/web/src/pages/app/dashboard/DashboardPage.tsx
[TimezoneSelector]: ../../packages/ui/commons/TimezoneSelector/TimezoneSelector.tsx
[DropdownMenu]: ../../packages/ui/shadcn/dropdown-menu.tsx
[AboutTab]: ../../apps/web/src/pages/app/setting/preferences/tabs/AboutTab.tsx
[TimePicker]: ../../packages/ui/commons/TimePicker/TimePicker.tsx
[ArticleCommand]: ../../apps/web/src/components/commons/Article/ArticleCommand.tsx
[DesktopAppSidebar]: ../../apps/desktop/src/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebar.tsx
[RoutineTaskMenu]: ../../apps/web/src/components/menus/RoutineTaskMenu/RoutineTaskMenuItem.tsx
[RootShelfMenu]: ../../apps/web/src/components/menus/RootShelfMenu/RootShelfMenuItem.tsx
[StationMenu]: ../../apps/web/src/components/menus/StationMenu/StationMenuItem.tsx
[UpgradeTab]: ../../apps/web/src/pages/app/setting/account/tabs/UpgradeTab.tsx
[GraphToolbar]: ../../apps/web/src/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskDependencyGraphToolbar.tsx
[MaterialPDFViewer]: ../../apps/web/src/components/core/MaterialViewer/MaterialPDFViewerContent.tsx
[Extendable]: ../../packages/ui/commons/Extendable/Extendable.tsx
[MaterialMenu]: ../../apps/web/src/components/menus/MaterialMenu/MaterialMenuItem.tsx
[PrivacyPolicySections]: ../../apps/web/src/pages/privacy-policy/PrivacyPolicySections.tsx
[DocumentPrivacyPolicy]: ../../apps/web/src/pages/document/privacy-policy/PrivacyPolicyContent.tsx
[MaterialViewerFrame]: ../../apps/web/src/components/core/MaterialViewer/MaterialViewerFrame.tsx
[SubShelfMenu]: ../../apps/web/src/components/menus/SubShelfMenu/SubShelfMenuItem.tsx
[TemplateEditor]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/CreateBlockPackPayloadEditor/CreateBlockPackPayloadTemplateEditor.tsx
[Versions]: ../../apps/web/src/pages/document/versions/Versions.tsx
[Resizable]: ../../packages/ui/shadcn/resizable.tsx
[TodoWidget]: ../../apps/web/src/components/widgets/basic/TodoWidget/TodoWidget.tsx
[PrivacyTab]: ../../apps/web/src/pages/app/setting/preferences/tabs/PrivacyTab.tsx
[PreferencesContent]: ../../apps/web/src/pages/app/setting/preferences/PreferencesPageContent.tsx
[RoutineTaskRecordTable]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineTaskRecordTable/RoutineTaskRecordTable.tsx
[BlockPackEditorContent]: ../../apps/web/src/components/core/BlockPackEditor/BlockPackEditorContent.tsx
[BlockPackHeader]: ../../apps/web/src/components/core/BlockPackEditor/BlockPackHeader.tsx
[BlockSideMenu]: ../../apps/web/src/components/core/BlockPackEditor/BlockSideMenu.tsx
[APIKey]: ../../apps/web/src/pages/document/api/APIKey.tsx
[AppCommand]: ../../apps/web/src/components/core/AppUtilitiesWrapper/AppCommand/AppCommand.tsx
[AppCommandItem]: ../../apps/web/src/components/core/AppUtilitiesWrapper/AppCommand/AppCommandItem.tsx
[AppSidebar]: ../../apps/web/src/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebar.tsx
[DesktopAppSidebar]: ../../apps/desktop/src/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebar.tsx
[Spinner]: ../../packages/ui/shadcn/spinner.tsx
[GraphCanvas]: ../../apps/web/src/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskDependencyGraphCanvas.tsx
[AccountSettingsPage]: ../../apps/web/src/pages/app/setting/account/AccountSettingsPage.tsx
[PreferencesPage]: ../../apps/web/src/pages/app/setting/preferences/PreferencesPage.tsx
[Breadcrumb]: ../../packages/ui/shadcn/breadcrumb.tsx
[ColorSelector]: ../../apps/web/src/components/commons/ColorSelector/ColorSelector.tsx
[Sidebar]: ../../packages/ui/shadcn/sidebar.tsx
[Editable]: ../../packages/ui/commons/Editable/Editable.tsx
[TemplatePatternEditor]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/TemplatePatternEditor.tsx
[BrowserPermissionsTab]: ../../apps/web/src/pages/app/setting/preferences/tabs/BrowserPermissionsTab.tsx
[Command]: ../../packages/ui/shadcn/command.tsx
[DataDeletion]: ../../apps/web/src/pages/document/data-deletion/DataDeletion.tsx
[PrivacyPolicy]: ../../apps/web/src/pages/document/privacy-policy/PrivacyPolicy.tsx
[TrashPage]: ../../apps/web/src/pages/app/trash/TrashPage.tsx
[ParticipantsDropdown]: ../../apps/web/src/components/core/BlockPackEditor/BlockPackParticipantsDropdown.tsx
[ShelfSharingDialog]: ../../packages/ui/dialogs/ShelfSharingOverviewDialog/ShelfSharingOverviewDialog.tsx
[Closeable]: ../../packages/ui/commons/Closeable/Closeable.tsx
[Dialog]: ../../packages/ui/shadcn/dialog.tsx
[AvatarIcon]: ../../packages/ui/icons/AvatarIcon.tsx
[LanguageIcon]: ../../apps/web/src/components/icons/LanguageIcon.tsx
[NoteIcon]: ../../apps/web/src/components/icons/NoteIcon.tsx
[OAuthIcon]: ../../apps/web/src/components/icons/OAuthIcon.tsx
[AuthPanel]: ../../apps/web/src/components/panels/AuthPanel/AuthPanel.tsx
[DesktopMultiPageDesign]: ../designs/ui/notegic-desktop-multi-pages/Screens/Dashboard.bl
[WindowTitleBar]: ../../apps/desktop/src/components/core/AppUtilitiesWrapper/WindowTitleBar.tsx
[WindowTabStrip]: ../../apps/desktop/src/components/core/AppUtilitiesWrapper/WindowTabStrip.tsx
[DesktopHomePage]: ../../apps/desktop/src/pages/app/home/HomePage.tsx
[DesktopBlockPackHeader]: ../../apps/desktop/src/components/core/BlockPackEditor/BlockPackHeader.tsx
[DesktopMaterialViewerFrame]: ../../apps/desktop/src/components/core/MaterialViewer/MaterialViewerFrame.tsx
[DesktopGraphToolbar]: ../../apps/desktop/src/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskDependencyGraphToolbar.tsx
[PublicAvatarImage]: ../../packages/ui/icons/PublicAvatarImage.tsx
[ShelfCaseIcon]: ../../packages/ui/icons/ShelfCaseIcon.tsx
[ShelfIcon]: ../../packages/ui/icons/ShelfIcon.tsx
[ThemeIcon]: ../../apps/web/src/components/icons/ThemeIcon.tsx
[TrainStationIcon]: ../../packages/ui/icons/TrainStationIcon.tsx
[LoadingIndicator]: ../../packages/ui/covers/LoadingCover/LoadingIndicator.tsx
[Ring]: ../../packages/ui/shadcn/ring.tsx
[ClockWidget]: ../../apps/web/src/components/widgets/basic/ClockWidget/ClockWidget.tsx
[ChartFrame]: ../../packages/ui/charts/ChartFrame/ChartFrame.tsx

[RecordFilters]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineRecordFilters/RoutineRecordFilters.tsx

[RoutineSearchOrder]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineSearchOrder/RoutineSearchOrder.tsx
[RoutineTaskTable]: ../../apps/web/src/components/core/RoutineOverviewer/RoutineTaskTable/RoutineTaskTable.tsx

[LocalDBRecoveryCover]: ../../packages/ui/covers/LocalDBRecoveryCover/LocalDBRecoveryCover.tsx

[PatternToggleButton]: ../../apps/web/src/components/core/BlockPackEditor/PatternToggleButton.tsx
