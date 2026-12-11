package api

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/soodia/lumio/backend/internal/config"
)

func TestAdminUpload(t *testing.T) {
	dir := t.TempDir()
	h := (&Server{Cfg: config.Config{AdminKey: "test-admin-key", UploadDir: dir}}).Handler()
	post := func(key string, body []byte) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/api/v1/admin/images", bytes.NewReader(body))
		r.Header.Set("X-Admin-Key", key)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	png := []byte("\x89PNG\r\n\x1a\n0000")

	if w := post("wrong", png); w.Code != 403 {
		t.Fatalf("bad key: %d", w.Code)
	}
	if w := post("test-admin-key", []byte(`<svg onload="alert(1)"/>`)); w.Code != 415 {
		t.Fatalf("svg: %d", w.Code)
	}
	if w := post("test-admin-key", append(png, make([]byte, maxImageBytes)...)); w.Code != 413 {
		t.Fatalf("oversize: %d", w.Code)
	}
	first := post("test-admin-key", png)
	if first.Code != 201 || !strings.Contains(first.Body.String(), `"/uploads/`) {
		t.Fatalf("upload: %d %s", first.Code, first.Body)
	}
	again := post("test-admin-key", png)
	if again.Code != 200 || again.Body.String() != first.Body.String() {
		t.Fatalf("repeat: %d %s", again.Code, again.Body)
	}
	files, _ := os.ReadDir(dir)
	if len(files) != 1 {
		t.Fatalf("want 1 file, got %d", len(files))
	}
	if info, _ := files[0].Info(); info.Mode().Perm() != 0o644 {
		t.Fatalf("mode %v", info.Mode())
	}
}
