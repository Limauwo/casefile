<script lang="ts">
  import "../app.css";
  import {
    Shield,
    LayoutDashboard,
    FolderOpen,
    FolderArchive,
    Clock,
    Settings,
    Search,
    AlertTriangle,
    Map,
    Menu,
    X as XIcon,
    LogOut,
  } from "lucide-svelte";
  import {
    searchQuery,
    filterStatus,
    filterPriority,
    clearAllData,
    initializeStore,
    isInitialized,
    authReady,
    authUser,
    syncError,
    isSyncing,
    signIn,
    signUp,
    signOut,
    reloadUserData,
  } from "$lib/store";
  import type { Status } from "$lib/store";
  import { isSupabaseConfigured } from "$lib/supabase";
  import { onMount } from "svelte";
  import { page } from "$app/stores";
  import { goto } from "$app/navigation";
  import { base } from "$app/paths";
  import { appPath } from "$lib/paths";

  $: currentPath = $page?.url?.pathname || "/";
  $: routePath = base && currentPath.startsWith(base)
    ? currentPath.slice(base.length) || "/"
    : currentPath;
  let showSettingsModal = false;
  let showMobileMenu = false;
  let showDesktopSidebar = true;
  let email = "";
  let password = "";
  let authMode: "sign_in" | "sign_up" = "sign_in";
  let authBusy = false;
  let authError = "";
  let authNotice = "";

  function filterAndGo(status: Status | "all") {
    $filterStatus = status;
    goto(appPath("/"));
    showMobileMenu = false;
  }

  onMount(() => {
    initializeStore();
  });

  async function submitAuth(event: SubmitEvent) {
    event.preventDefault();
    authBusy = true;
    authError = "";
    authNotice = "";

    try {
      if (authMode === "sign_up") {
        await signUp(email.trim(), password);
        authNotice = "Account created. Check your email if confirmation is enabled, then sign in.";
      } else {
        await signIn(email.trim(), password);
      }
    } catch (error) {
      authError = error instanceof Error ? error.message : String(error);
    } finally {
      authBusy = false;
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
    } catch (error) {
      syncError.set(`Could not sign out: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  $: breadcrumb = (() => {
    if (routePath === "/") return "command-center";
    if (routePath === "/evidence-board") return "evidence-board";
    if (routePath.startsWith("/case/")) return `dossier`;
    if (routePath === "/investigations/open")
      return "investigations / open-cases";
    return routePath.replace("/", "");
  })();
</script>

{#if isSupabaseConfigured && (!$authReady || (!!$authUser && !$isInitialized))}
  <div class="min-h-screen bg-background flex items-center justify-center p-6">
    <div class="w-full max-w-md border border-border bg-surface p-8 text-center">
      <Shield size={32} class="text-accent mx-auto mb-4" />
      <h1 class="font-mono font-bold text-xl tracking-wider text-primary">CASEFILE</h1>
      <p class="font-mono text-xs text-secondary tracking-widest mt-1 mb-6">SECURE DATA LINK</p>
      {#if $syncError}
        <div role="alert" class="text-sm text-accent mb-5">
          {$syncError}
          <button on:click={reloadUserData} class="underline ml-2">Retry</button>
        </div>
      {:else}
        <p class="text-sm text-secondary">Connecting to your account...</p>
      {/if}
    </div>
  </div>
{:else if isSupabaseConfigured && !$authUser}
  <div class="min-h-screen bg-background flex items-center justify-center p-6">
    <form
      on:submit={submitAuth}
      class="w-full max-w-md border border-border bg-surface p-8"
    >
      <div class="text-center mb-8">
        <Shield size={32} class="text-accent mx-auto mb-4" />
        <h1 class="font-mono font-bold text-xl tracking-wider text-primary">CASEFILE</h1>
        <p class="font-mono text-xs text-secondary tracking-widest mt-1">AUTHORIZED ACCESS ONLY</p>
      </div>

      <h2 class="font-mono text-lg text-primary mb-5">
        {authMode === "sign_in" ? "SIGN IN" : "CREATE ACCOUNT"}
      </h2>
      <label class="block text-xs font-mono text-secondary mb-2" for="account-email">EMAIL</label>
      <input
        id="account-email"
        type="email"
        autocomplete="email"
        bind:value={email}
        required
        class="w-full bg-background border border-border text-primary px-3 py-2 mb-4 focus:outline-none focus:border-accent"
      />
      <label class="block text-xs font-mono text-secondary mb-2" for="account-password">PASSWORD</label>
      <input
        id="account-password"
        type="password"
        autocomplete={authMode === "sign_in" ? "current-password" : "new-password"}
        bind:value={password}
        minlength="6"
        required
        class="w-full bg-background border border-border text-primary px-3 py-2 mb-5 focus:outline-none focus:border-accent"
      />

      {#if authError}
        <p role="alert" class="text-sm text-accent mb-4">{authError}</p>
      {/if}
      {#if authNotice}
        <p role="status" class="text-sm text-status mb-4">{authNotice}</p>
      {/if}

      <button
        type="submit"
        disabled={authBusy}
        class="w-full bg-accent hover:bg-accent/90 disabled:opacity-50 text-primary px-4 py-2 font-mono text-sm"
      >
        {authBusy ? "PLEASE WAIT..." : authMode === "sign_in" ? "SIGN IN" : "CREATE ACCOUNT"}
      </button>
      <button
        type="button"
        on:click={() => {
          authMode = authMode === "sign_in" ? "sign_up" : "sign_in";
          authError = "";
          authNotice = "";
        }}
        class="w-full text-secondary hover:text-primary mt-5 text-sm"
      >
        {authMode === "sign_in" ? "Need an account? Create one" : "Already registered? Sign in"}
      </button>
    </form>
  </div>
{:else}
<div class="flex h-screen overflow-hidden bg-background">
  <!-- Sidebar (desktop) -->
  {#if showDesktopSidebar}
  <aside class="w-64 border-r border-border bg-surface flex-col hidden md:flex">
    <div class="p-6 border-b border-border">
      <div class="flex items-center gap-3 text-accent mb-1">
        <Shield size={24} />
        <h1 class="font-mono font-bold text-xl tracking-wider">CASEFILE</h1>
      </div>
      <p class="font-mono text-xs text-secondary tracking-widest">
        SYS.ID // 8472-X
      </p>
    </div>

    <nav class="flex-1 overflow-y-auto py-4">
      <ul class="space-y-1 px-3">
        <li>
          <a
            href={appPath("/")}
            on:click={() => ($filterStatus = "all")}
            aria-current={routePath === "/" && $filterStatus === "all" ? "page" : undefined}
            class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm {routePath ===
            '/' && $filterStatus === 'all'
              ? 'bg-border text-primary font-medium'
              : 'text-secondary hover:text-primary hover:bg-border/50'}"
          >
            <LayoutDashboard size={18} />
            Command Center
          </a>
        </li>
        <li>
          <a
            href={appPath("/evidence-board")}
            class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm {routePath.startsWith(
              '/evidence-board',
            )
              ? 'bg-border text-primary font-medium'
              : 'text-secondary hover:text-primary hover:bg-border/50'}"
          >
            <Map size={18} />
            Evidence Board
          </a>
        </li>
        <li class="pt-4 pb-2 px-3">
          <p
            class="font-mono text-xs text-secondary font-semibold tracking-wider"
          >
            INVESTIGATIONS
          </p>
        </li>
        <li>
          <button
            on:click={() => filterAndGo("open")}
            aria-current={routePath === "/" && $filterStatus === "open" ? "page" : undefined}
            class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm {routePath ===
            '/' && $filterStatus === 'open'
              ? 'bg-border text-primary font-medium'
              : 'text-secondary hover:text-primary hover:bg-border/50'}"
          >
            <FolderOpen size={18} />
            Open Cases
          </button>
        </li>
        <li>
          <button
            on:click={() => filterAndGo("in_progress")}
            aria-current={routePath === "/" && $filterStatus === "in_progress" ? "page" : undefined}
            class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm {$filterStatus ===
              'in_progress' && routePath === '/'
              ? 'bg-border text-primary font-medium'
              : 'text-secondary hover:text-primary hover:bg-border/50'}"
          >
            <Clock size={18} />
            In Progress
          </button>
        </li>
        <li>
          <button
            on:click={() => filterAndGo("closed")}
            aria-current={routePath === "/" && $filterStatus === "closed" ? "page" : undefined}
            class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm {$filterStatus ===
              'closed' && routePath === '/'
              ? 'bg-border text-primary font-medium'
              : 'text-secondary hover:text-primary hover:bg-border/50'}"
          >
            <FolderArchive size={18} />
            Closed Cases
          </button>
        </li>
        <li class="pt-4 pb-2 px-3">
          <p
            class="font-mono text-xs text-secondary font-semibold tracking-wider"
          >
            PRIORITY
          </p>
        </li>
        <li>
          <select
            bind:value={$filterPriority}
            class="w-full bg-background border border-border text-sm rounded-sm px-3 py-1.5 focus:outline-none focus:border-accent text-primary appearance-none mx-3 font-mono"
            style="width: calc(100% - 24px)"
          >
            <option value="all">ALL PRIORITIES</option>
            <option value="low">LOW</option>
            <option value="medium">MEDIUM</option>
            <option value="high">HIGH</option>
            <option value="critical">CRITICAL</option>
          </select>
        </li>
      </ul>
    </nav>

    <div class="p-4 border-t border-border">
      <button
        on:click={() => (showSettingsModal = true)}
        class="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-sm text-secondary hover:text-primary hover:bg-border/50 transition-colors"
      >
        <Settings size={18} />
        System Settings
      </button>
    </div>
  </aside>
  {/if}

  <!-- Main Content -->
  <main class="flex-1 flex flex-col min-w-0 overflow-hidden">
    <!-- Topbar -->
    <header
      class="h-16 border-b border-border bg-surface flex items-center justify-between px-6 shrink-0"
    >
      <div class="flex items-center gap-4">
        <!-- Desktop sidebar toggle -->
        <button
          on:click={() => (showDesktopSidebar = !showDesktopSidebar)}
          class="hidden md:inline-flex text-secondary hover:text-primary transition-colors"
          aria-label={showDesktopSidebar ? "Hide sidebar" : "Show sidebar"}
          aria-expanded={showDesktopSidebar}
          title={showDesktopSidebar ? "Hide sidebar" : "Show sidebar"}
        >
          <Menu size={20} />
        </button>
        <!-- Mobile menu button -->
        <button
          on:click={() => (showMobileMenu = !showMobileMenu)}
          class="md:hidden text-secondary hover:text-primary transition-colors"
        >
          <Menu size={20} />
        </button>
        <div class="font-mono text-sm text-secondary hidden sm:block">
          <span class="text-primary">root</span> / {breadcrumb}
        </div>
      </div>

      <div class="flex items-center gap-6">
        <div class="relative hidden sm:block">
          <Search
            size={16}
            class="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
          />
          <input
            type="text"
            bind:value={$searchQuery}
            placeholder="Search records..."
            class="bg-background border border-border text-sm rounded-sm pl-10 pr-4 py-1.5 focus:outline-none focus:border-accent text-primary w-64 placeholder-secondary font-mono"
          />
        </div>

        <div class="flex items-center gap-4">
          <div class="text-xs font-mono text-secondary">
            {new Date().toISOString().split("T")[0]}
          </div>
          <div class="flex items-center gap-2">
            <div class="w-2 h-2 rounded-full bg-status animate-pulse"></div>
            <span class="text-xs font-mono text-status">SYS.ONLINE</span>
          </div>
          {#if isSupabaseConfigured}
            <div class="text-xs font-mono text-status">
              {$isSyncing ? "SYNCING..." : "CLOUD SYNC"}
            </div>
            <button
              on:click={handleSignOut}
              class="flex items-center gap-1 text-xs font-mono text-secondary hover:text-primary"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={14} /> SIGN OUT
            </button>
          {:else}
            <span class="text-xs font-mono text-accent">LOCAL ONLY</span>
          {/if}
        </div>
      </div>
    </header>

    <!-- Mobile sidebar overlay -->
    {#if showMobileMenu}
      <div class="fixed inset-0 z-50 md:hidden">
        <button
          class="absolute inset-0 bg-background/80"
          on:click={() => (showMobileMenu = false)}
          aria-label="Close menu"
        ></button>
        <div
          class="absolute left-0 top-0 h-full w-64 bg-surface border-r border-border flex flex-col z-10"
        >
          <div
            class="p-4 border-b border-border flex items-center justify-between"
          >
            <div class="flex items-center gap-2 text-accent">
              <Shield size={20} />
              <span class="font-mono font-bold">CASEFILE</span>
            </div>
            <button
              on:click={() => (showMobileMenu = false)}
              class="text-secondary hover:text-primary"
            >
              <XIcon size={20} />
            </button>
          </div>
          <nav class="flex-1 py-4 overflow-y-auto">
            <ul class="space-y-1 px-3">
              <li>
                <a
                  href={appPath("/")}
                  on:click={() => {
                    $filterStatus = "all";
                    showMobileMenu = false;
                  }}
                  aria-current={routePath === "/" && $filterStatus === "all" ? "page" : undefined}
                  class="flex items-center gap-3 px-3 py-2 text-sm {routePath ===
                  '/' && $filterStatus === 'all'
                    ? 'bg-border text-primary'
                    : 'text-secondary'}"
                >
                  <LayoutDashboard size={18} /> Command Center
                </a>
              </li>
              <li>
                <a
                  href={appPath("/evidence-board")}
                  on:click={() => (showMobileMenu = false)}
                  class="flex items-center gap-3 px-3 py-2 text-sm {routePath.startsWith(
                    '/evidence-board',
                  )
                    ? 'bg-border text-primary'
                    : 'text-secondary'}"
                >
                  <Map size={18} /> Evidence Board
                </a>
              </li>
              <li class="pt-4 pb-2 px-3">
                <p
                  class="font-mono text-xs text-secondary font-semibold tracking-wider"
                >
                  FILTER BY STATUS
                </p>
              </li>
              <li>
                <button
                  on:click={() => filterAndGo("open")}
                  aria-current={routePath === "/" && $filterStatus === "open" ? "page" : undefined}
                  class="w-full flex items-center gap-3 px-3 py-2 text-sm {routePath ===
                  '/' && $filterStatus === 'open'
                    ? 'bg-border text-primary'
                    : 'text-secondary'}"
                >
                  <FolderOpen size={18} /> Open Cases
                </button>
              </li>
              <li>
                <button
                  on:click={() => filterAndGo("in_progress")}
                  aria-current={routePath === "/" && $filterStatus === "in_progress" ? "page" : undefined}
                  class="w-full flex items-center gap-3 px-3 py-2 text-sm {routePath === '/' && $filterStatus === 'in_progress' ? 'bg-border text-primary' : 'text-secondary'}"
                  ><Clock size={18} /> In Progress</button
                >
              </li>
              <li>
                <button
                  on:click={() => filterAndGo("closed")}
                aria-current={routePath === "/" && $filterStatus === "closed" ? "page" : undefined}
                class="w-full flex items-center gap-3 px-3 py-2 text-sm {routePath === '/' && $filterStatus === 'closed' ? 'bg-border text-primary' : 'text-secondary'}"
                  ><FolderArchive size={18} /> Closed</button
                >
              </li>
              <li class="pt-4">
                <button
                  on:click={() => {
                    showSettingsModal = true;
                    showMobileMenu = false;
                  }}
                  class="w-full flex items-center gap-3 px-3 py-2 text-sm text-secondary"
                  ><Settings size={18} /> Settings</button
                >
              </li>
            </ul>
          </nav>
        </div>
      </div>
    {/if}

    <!-- Page Content -->
    <div class="flex-1 overflow-auto p-4 lg:p-8">
      {#if !isSupabaseConfigured}
        <div class="mb-5 border border-accent/50 bg-surface px-4 py-3 text-sm text-secondary">
          <span class="font-mono text-accent">LOCAL MODE:</span>
          Backend belum dikonfigurasi. Progress hanya tersimpan di browser ini.
          Isi <code>PUBLIC_SUPABASE_URL</code> dan <code>PUBLIC_SUPABASE_ANON_KEY</code> untuk mengaktifkan akun dan cloud sync.
        </div>
      {/if}
      {#if $syncError}
        <div role="alert" class="mb-5 border border-accent bg-surface px-4 py-3 text-sm text-accent">
          {$syncError}
        </div>
      {/if}
      <slot />
    </div>
  </main>
</div>

<!-- Settings Modal for Clearing Data -->
{#if showSettingsModal}
  <div
    class="fixed inset-0 bg-background/90 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
  >
    <div
      class="bg-surface border border-accent w-full max-w-sm rounded-sm shadow-2xl p-6 text-center"
    >
      <AlertTriangle size={48} class="text-accent mx-auto mb-4" />
      <h3 class="font-mono font-bold text-lg text-primary mb-2">
        SYSTEM PURGE
      </h3>
      <p class="text-sm text-secondary mb-6">
        This permanently deletes all cases, notes, and activity history
        {isSupabaseConfigured ? " from your account" : " from this browser"}.
        This action cannot be undone.
      </p>

      <div class="flex gap-4 justify-center">
        <button
          on:click={() => (showSettingsModal = false)}
          class="text-secondary hover:text-primary px-4 py-2 font-mono text-sm transition-colors"
        >
          ABORT
        </button>
        <button
          on:click={() => {
            clearAllData();
            showSettingsModal = false;
          }}
          class="bg-accent hover:bg-accent/90 text-primary px-4 py-2 rounded-sm font-mono text-sm transition-colors flex items-center gap-2"
        >
          EXECUTE PURGE
        </button>
      </div>
    </div>
  </div>
{/if}
{/if}
