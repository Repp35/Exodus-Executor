#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>

#include <cstdint>
#include <cstdlib>
#include <cwchar>
#include <iostream>
#include <string>
#include <vector>

namespace {
struct Handle {
    HANDLE value = nullptr;
    ~Handle() { if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value); }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
    explicit Handle(HANDLE handle) : value(handle) {}
};

bool remote_module(DWORD pid, const wchar_t* name, std::uintptr_t& base) {
    Handle snapshot(CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid));
    if (snapshot.value == INVALID_HANDLE_VALUE) return false;
    MODULEENTRY32W entry{};
    entry.dwSize = sizeof(entry);
    for (BOOL found = Module32FirstW(snapshot.value, &entry); found;
         found = Module32NextW(snapshot.value, &entry)) {
        if (_wcsicmp(entry.szModule, name) == 0) {
            base = reinterpret_cast<std::uintptr_t>(entry.modBaseAddr);
            return true;
        }
    }
    return false;
}

int fail(const wchar_t* operation) {
    std::wcerr << operation << L" falhou (Win32 " << GetLastError() << L")\n";
    return 1;
}
} // namespace

int wmain(int argc, wchar_t** argv) {
    if (argc != 3) {
        std::wcerr << L"Uso: exodus_injector.exe <pid> <dll-absoluta>\n";
        return 2;
    }
    wchar_t* end = nullptr;
    const unsigned long parsed = std::wcstoul(argv[1], &end, 10);
    if (!parsed || !end || *end != L'\0') return 2;
    const DWORD pid = static_cast<DWORD>(parsed);
    const DWORD attributes = GetFileAttributesW(argv[2]);
    if (attributes == INVALID_FILE_ATTRIBUTES || (attributes & FILE_ATTRIBUTE_DIRECTORY)) {
        std::wcerr << L"DLL não encontrada\n";
        return 2;
    }

    // Resolve the actual module containing LoadLibraryW. Its export may be
    // forwarded from kernel32 to KernelBase on this version of Windows.
    HMODULE owner = nullptr;
    const auto loader = reinterpret_cast<const void*>(&LoadLibraryW);
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS |
                            GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                            reinterpret_cast<LPCWSTR>(loader), &owner)) return fail(L"GetModuleHandleExW");
    wchar_t owner_path[MAX_PATH]{};
    if (!GetModuleFileNameW(owner, owner_path, MAX_PATH)) return fail(L"GetModuleFileNameW");
    const wchar_t* name = std::wcsrchr(owner_path, L'\\');
    name = name ? name + 1 : owner_path;
    std::uintptr_t remote_base = 0;
    if (!remote_module(pid, name, remote_base)) return fail(L"Localizar módulo do sistema no alvo");
    const auto remote_loader = remote_base +
        (reinterpret_cast<std::uintptr_t>(loader) - reinterpret_cast<std::uintptr_t>(owner));

    Handle process(OpenProcess(PROCESS_CREATE_THREAD | PROCESS_QUERY_INFORMATION |
                               PROCESS_VM_OPERATION | PROCESS_VM_WRITE | PROCESS_VM_READ,
                               FALSE, pid));
    if (!process.value) return fail(L"OpenProcess");
    const std::size_t bytes = (std::wcslen(argv[2]) + 1) * sizeof(wchar_t);
    void* memory = VirtualAllocEx(process.value, nullptr, bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!memory) return fail(L"VirtualAllocEx");
    SIZE_T written = 0;
    if (!WriteProcessMemory(process.value, memory, argv[2], bytes, &written) || written != bytes) {
        VirtualFreeEx(process.value, memory, 0, MEM_RELEASE);
        return fail(L"WriteProcessMemory");
    }
    auto start = reinterpret_cast<LPTHREAD_START_ROUTINE>(remote_loader);
    Handle thread(CreateRemoteThread(process.value, nullptr, 0, start, memory, 0, nullptr));
    if (!thread.value) {
        VirtualFreeEx(process.value, memory, 0, MEM_RELEASE);
        return fail(L"CreateRemoteThread");
    }
    const DWORD waited = WaitForSingleObject(thread.value, 10000);
    if (waited != WAIT_OBJECT_0) {
        // Do not free remote memory while the remote thread may still read it.
        return fail(L"Aguardar carregamento da DLL");
    }
    DWORD result = 0;
    const BOOL got_exit = GetExitCodeThread(thread.value, &result);
    VirtualFreeEx(process.value, memory, 0, MEM_RELEASE);
    if (!got_exit || !result) return fail(L"LoadLibraryW no processo alvo");
    return 0;
}
