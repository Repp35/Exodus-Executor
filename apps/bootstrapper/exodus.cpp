#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shellapi.h>
#include <winver.h>
#include <urlmon.h>
#include <bcrypt.h>
#include <string>
#include <vector>

#include "version.h"

namespace {

std::wstring join(const std::wstring& left, const wchar_t* right) {
    return left + L"\\" + right;
}

bool exists(const std::wstring& path) {
    return GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES;
}

std::wstring installed_app(const std::wstring& directory) {
    for (const auto* name : {L"exodus-desktop.exe", L"Exodus Executor.exe", L"Exodus.exe"}) {
        auto path = join(directory, name);
        if (exists(path)) return path;
    }
    return {};
}

// Compare the installed app, not a marker: the app's own updater can replace it.
bool current_version(const std::wstring& path) {
    DWORD unused = 0;
    DWORD size = GetFileVersionInfoSizeW(path.c_str(), &unused);
    if (!size) return false;
    std::vector<BYTE> buffer(size);
    VS_FIXEDFILEINFO* info = nullptr;
    UINT length = 0;
    if (!GetFileVersionInfoW(path.c_str(), 0, size, buffer.data()) ||
        !VerQueryValueW(buffer.data(), L"\\", reinterpret_cast<void**>(&info), &length) ||
        !info || length < sizeof(VS_FIXEDFILEINFO)) return false;
    const unsigned long long installed =
        (static_cast<unsigned long long>(HIWORD(info->dwFileVersionMS)) << 32) |
        (static_cast<unsigned long long>(LOWORD(info->dwFileVersionMS)) << 16) |
        HIWORD(info->dwFileVersionLS);
    const unsigned long long bundled =
        (static_cast<unsigned long long>(EXODUS_VERSION_MAJOR) << 32) |
        (static_cast<unsigned long long>(EXODUS_VERSION_MINOR) << 16) |
        EXODUS_VERSION_PATCH;
    return installed >= bundled;
}

bool valid_installer(const std::wstring& path) {
    HANDLE file = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr,
                              OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return false;
    BCRYPT_ALG_HANDLE algorithm = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
    BYTE result[32] = {};
    bool ok = BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA256_ALGORITHM, nullptr, 0) == 0 &&
              BCryptCreateHash(algorithm, &hash, nullptr, 0, nullptr, 0, 0) == 0;
    BYTE buffer[65536];
    DWORD count = 0;
    while (ok) {
        if (!ReadFile(file, buffer, sizeof(buffer), &count, nullptr)) { ok = false; break; }
        if (!count) break;
        ok = BCryptHashData(hash, buffer, count, 0) == 0;
    }
    ok = ok && BCryptFinishHash(hash, result, sizeof(result), 0) == 0;
    if (hash) BCryptDestroyHash(hash);
    if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0);
    CloseHandle(file);
    static const wchar_t hex[] = L"0123456789abcdef";
    std::wstring digest;
    for (BYTE byte : result) { digest += hex[byte >> 4]; digest += hex[byte & 15]; }
    return ok && digest == EXODUS_INSTALLER_SHA256;
}

bool install() {
    wchar_t temp[MAX_PATH + 1] = {};
    if (!GetTempPathW(MAX_PATH, temp)) return false;
    wchar_t filename[MAX_PATH + 1] = {};
    if (!GetTempFileNameW(temp, L"EXD", 0, filename)) return false;
    std::wstring path(filename);
    // NSIS needs an .exe suffix to run reliably through Windows policies.
    DeleteFileW(path.c_str());
    path += L".exe";
    bool ok = false;
#ifdef EXODUS_TEST_BUILD
    wchar_t source[MAX_PATH + 1] = {};
    DWORD source_length = GetEnvironmentVariableW(L"EXODUS_TEST_INSTALLER", source, MAX_PATH);
    ok = source_length && source_length < MAX_PATH && CopyFileW(source, path.c_str(), FALSE);
#else
    ok = SUCCEEDED(URLDownloadToFileW(nullptr, EXODUS_INSTALLER_URL, path.c_str(), 0, nullptr));
#endif
    ok = ok && valid_installer(path);
    if (ok) {
        std::wstring command = L"\"" + path + L"\" /S";
        std::vector<wchar_t> args(command.begin(), command.end());
        args.push_back(0);
        STARTUPINFOW startup{sizeof(startup)};
        PROCESS_INFORMATION process{};
        ok = CreateProcessW(path.c_str(), args.data(), nullptr, nullptr, FALSE, 0,
                            nullptr, nullptr, &startup, &process) != 0;
        if (ok) {
            WaitForSingleObject(process.hProcess, INFINITE);
            DWORD exit_code = 1;
            ok = GetExitCodeProcess(process.hProcess, &exit_code) && exit_code == 0;
            CloseHandle(process.hThread);
            CloseHandle(process.hProcess);
        }
    }
    DeleteFileW(path.c_str());
    return ok;
}
} // namespace

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
    // NSIS and the app must never race with another bootstrapper invocation.
    HANDLE mutex = CreateMutexW(nullptr, TRUE, L"Local\\ExodusExecutorBootstrapper");
    if (!mutex) return 1;
    if (GetLastError() == ERROR_ALREADY_EXISTS) WaitForSingleObject(mutex, INFINITE);
    wchar_t local[MAX_PATH + 1] = {};
    DWORD length = GetEnvironmentVariableW(L"LOCALAPPDATA", local, MAX_PATH);
    std::wstring directory = length && length < MAX_PATH
        ? join(local, L"Exodus Executor") : L"";
    auto app = directory.empty() ? L"" : installed_app(directory);
    if (app.empty() || !current_version(app) ||
        !exists(join(directory, L"sol_worker.exe"))) {
        if (!install()) {
            MessageBoxW(nullptr, L"Não foi possível preparar o Exodus. Tente novamente.",
                        L"Exodus Executor", MB_ICONERROR);
            ReleaseMutex(mutex);
            CloseHandle(mutex);
            return 1;
        }
        app = installed_app(directory);
    }
    if (app.empty() || reinterpret_cast<INT_PTR>(ShellExecuteW(
            nullptr, L"open", app.c_str(), nullptr, directory.c_str(), SW_SHOWNORMAL)) <= 32) {
        MessageBoxW(nullptr, L"O Exodus foi preparado, mas não abriu. Confira a instalação.",
                    L"Exodus Executor", MB_ICONERROR);
        ReleaseMutex(mutex);
        CloseHandle(mutex);
        return 1;
    }
    ReleaseMutex(mutex);
    CloseHandle(mutex);
    return 0;
}
