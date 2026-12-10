package api

// Accounts live in Tichi: one user table for every app on tichikids.ir. This API forwards signup and
// login to Tichi and keeps only a mirror row (same id, username, name) for scores and follows.

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/soodia/lumio/backend/internal/httpx"
)

// Same rule as the Tichi signup form.
var usernameRe = regexp.MustCompile(`^[\p{L}\p{N}_.]{4,32}$`)

type authReq struct {
	Username    string `json:"username"`
	Password    string `json:"password"`
	Phone       string `json:"phone"`
	SchoolName  string `json:"school_name"`
	DisplayName string `json:"display_name"`
}

type profile struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
}

type tichiSession struct {
	Profile struct {
		ID       string `json:"id"`
		Username string `json:"username"`
		Name     string `json:"name"`
	} `json:"profile"`
}

var identityClient = &http.Client{Timeout: 10 * time.Second}

// identity calls the Tichi API and decodes a 2xx body into out. It returns the HTTP status.
func (s *Server) identity(ctx context.Context, method, path string, body, out any) (int, error) {
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			return 0, err
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, s.Cfg.IdentityURL+path, &buf)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := identityClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	if res.StatusCode < 300 && out != nil {
		if err := json.NewDecoder(res.Body).Decode(out); err != nil {
			return 0, err
		}
	}
	return res.StatusCode, nil
}

// clientHash is what Tichi's browser code sends: "salt:sha256hex(salt:password)".
func clientHash(salt, password string) string {
	sum := sha256.Sum256([]byte(salt + ":" + password))
	return salt + ":" + hex.EncodeToString(sum[:])
}

func identityDown(w http.ResponseWriter, status int, err error) {
	log.Printf("identity: status=%d err=%v", status, err)
	httpx.Error(w, 502, "IDENTITY_UNAVAILABLE", "account service unavailable")
}

func (s *Server) startSession(w http.ResponseWriter, r *http.Request, status int, t tichiSession) {
	p := profile{ID: t.Profile.ID, Username: t.Profile.Username, DisplayName: t.Profile.Name}
	_, err := s.DB.Exec(r.Context(),
		`INSERT INTO users (id, username, display_name) VALUES ($1,$2,$3)
		 ON CONFLICT (id) DO UPDATE SET username=EXCLUDED.username, display_name=EXCLUDED.display_name,
		   updated_at=now(), is_deleted=FALSE, deleted_at=NULL`, p.ID, p.Username, p.DisplayName)
	if err != nil {
		log.Printf("mirror user: %v", err)
		httpx.Error(w, 500, "INTERNAL", "could not open session")
		return
	}
	httpx.JSON(w, status, map[string]any{"token": s.signToken(p.ID), "user": p})
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var in authReq
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	switch {
	case !usernameRe.MatchString(in.Username):
		httpx.Error(w, 400, "INVALID_USERNAME", "username must be 4-32 letters, digits, _ or .")
		return
	case utf8.RuneCountInString(in.Password) < 4 || len(in.Password) > 72:
		httpx.Error(w, 400, "INVALID_PASSWORD", "password must be at least 4 characters")
		return
	}
	name := strings.TrimSpace(in.DisplayName)
	if name == "" {
		name = in.Username
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		httpx.Error(w, 500, "INTERNAL", "could not create account")
		return
	}
	var t tichiSession
	status, err := s.identity(r.Context(), "POST", "/api/v1/auth/register", map[string]any{
		"name": name, "username": in.Username, "avatar_url": "🦁",
		"password_hash": clientHash(hex.EncodeToString(salt), in.Password),
		"school_name": in.SchoolName, "phone": in.Phone,
	}, &t)
	switch {
	case status == 409:
		httpx.Error(w, 409, "DUPLICATE_USERNAME", "username already taken")
	case err != nil || status != 201:
		identityDown(w, status, err)
	default:
		s.startSession(w, r, 201, t)
	}
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in authReq
	if !httpx.Decode(w, r, &in) {
		return
	}
	u := strings.ToLower(strings.TrimSpace(in.Username))
	// same error for unknown user and wrong password
	bad := func() { httpx.Error(w, 401, "BAD_CREDENTIALS", "wrong username or password") }
	var salt struct {
		Salt string `json:"salt"`
	}
	status, err := s.identity(r.Context(), "GET", "/api/v1/auth/salt?username="+url.QueryEscape(u), nil, &salt)
	if status == 404 {
		bad()
		return
	}
	if err != nil || status != 200 {
		identityDown(w, status, err)
		return
	}
	var t tichiSession
	status, err = s.identity(r.Context(), "POST", "/api/v1/auth/login",
		map[string]string{"username": u, "password_hash": clientHash(salt.Salt, in.Password)}, &t)
	switch {
	case status == 401:
		bad()
	case status == 429:
		httpx.Error(w, 429, "RATE_LIMITED", "too many attempts, try later")
	case err != nil || status != 200:
		identityDown(w, status, err)
	default:
		s.startSession(w, r, 200, t)
	}
}

func (s *Server) getMe(w http.ResponseWriter, r *http.Request, uid string) {
	var p profile
	err := s.DB.QueryRow(r.Context(),
		`SELECT id::text, username, display_name FROM users WHERE id=$1 AND is_deleted=FALSE`, uid).
		Scan(&p.ID, &p.Username, &p.DisplayName)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, 401, "UNAUTHORIZED", "login required")
		return
	}
	if err != nil {
		httpx.Error(w, 500, "INTERNAL", "lookup failed")
		return
	}
	httpx.JSON(w, 200, p)
}
