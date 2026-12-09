import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api, clearToken, setToken } from "../../lib/api.js";

function createAuthRequest(type, path) {
  return createAsyncThunk(`auth/${type}`, async (payload, { rejectWithValue }) => {
    try {
      const data = await api(path, { method: "POST", body: JSON.stringify(payload) });
      setToken(data.token);
      return data.user;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  });
}

export const login = createAuthRequest("login", "/auth/login");
export const signup = createAuthRequest("signup", "/auth/signup");
export const candidateLogin = createAuthRequest("candidateLogin", "/candidate/auth/login");
export const candidateSignup = createAuthRequest("candidateSignup", "/candidate/auth/signup");

function createCurrentUserRequest(type, path) {
  return createAsyncThunk(`auth/${type}`, async (_, { rejectWithValue }) => {
    try {
      const data = await api(path);
      return data.user;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  });
}

export const loadMe = createCurrentUserRequest("loadMe", "/auth/me");
export const loadCandidateMe = createCurrentUserRequest("loadCandidateMe", "/candidate/auth/me");

const authRequests = [login, signup, candidateLogin, candidateSignup, loadMe, loadCandidateMe];

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    status: "idle",
    error: null
  },
  reducers: {
    clearAuth(state) {
      state.user = null;
      state.status = "idle";
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    authRequests.forEach((request) => {
      builder
        .addCase(request.pending, (state) => {
          state.status = "loading";
          state.error = null;
        })
        .addCase(request.fulfilled, (state, action) => {
          state.user = action.payload;
          state.status = "succeeded";
          state.error = null;
        })
        .addCase(request.rejected, (state, action) => {
          state.status = "failed";
          state.error = action.payload || "Authentication request failed.";
        });
    });
  }
});

export const logout = () => (dispatch) => {
  clearToken();
  dispatch(authSlice.actions.clearAuth());
};

export const { clearAuth } = authSlice.actions;
export const selectAuthUser = (state) => state.auth.user;
export const selectAuthStatus = (state) => state.auth.status;
export const selectAuthError = (state) => state.auth.error;

export default authSlice.reducer;
