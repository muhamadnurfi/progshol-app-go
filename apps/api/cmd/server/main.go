package main

import (
	"log"
	"net/http"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/muhamadnurfi/progshol-app/api/internal/config"
	"github.com/muhamadnurfi/progshol-app/api/internal/database"
	"github.com/muhamadnurfi/progshol-app/api/internal/middleware"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/admin"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/approvals"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/auth"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/budgetrevisions"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/dashboard"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/finance"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/monitoring"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/programs"
	"github.com/muhamadnurfi/progshol-app/api/internal/modules/reports"
	"gorm.io/gorm"
)

func newRouter(db *gorm.DB, cfg *config.Config) (*gin.Engine, *middleware.RateLimiter) {
	r := gin.New()
	r.Use(gin.Recovery())
	if gin.Mode() != gin.TestMode {
		r.Use(gin.Logger())
	}

	// Middleware global: Request ID & HTTP Security Headers
	r.Use(middleware.RequestID(), middleware.SecurityHeaders())

	// CORS agar TanStack Start (localhost:3000) bisa akses API + cookie auth + baca header unduhan & request ID
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Request-Id"},
		ExposeHeaders:    []string{"Content-Disposition", "X-Request-Id", "Retry-After"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	loginRateLimiter := middleware.NewRateLimiter(cfg.LoginRateLimitPerMin, time.Minute)

	authHandler := auth.NewHandler(db, cfg)
	adminHandler := admin.NewHandler(db)
	programHandler := programs.NewHandler(db)
	approvalHandler := approvals.NewHandler(db)
	financeHandler := finance.NewHandler(db)
	budgetRevisionHandler := budgetrevisions.NewHandler(db)
	monitoringHandler := monitoring.NewHandler(db)
	dashboardHandler := dashboard.NewHandler(db)
	reportsHandler := reports.NewHandler(db)

	api := r.Group("/api/v1")
	{
		api.GET("/health", func(c *gin.Context) {
			sqlDB, err := db.DB()
			if err != nil || sqlDB.Ping() != nil {
				c.JSON(http.StatusServiceUnavailable, gin.H{
					"status":   "error",
					"database": "disconnected",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"status":   "ok",
				"env":      cfg.AppEnv,
				"database": "connected",
			})
		})

		authGroup := api.Group("/auth")
		{
			authGroup.POST("/login", loginRateLimiter.Middleware(), authHandler.Login)
			authGroup.POST("/logout", authHandler.Logout)
			authGroup.GET("/me", middleware.RequireAuth(cfg.JWTSecret), authHandler.Me)
			authGroup.POST("/change-password", middleware.RequireAuth(cfg.JWTSecret), authHandler.ChangePassword)
		}

		adminGroup := api.Group("admin")
		adminGroup.Use(middleware.RequireAuth(cfg.JWTSecret), middleware.RequireRoles("admin"))
		{
			adminGroup.GET("/roles", adminHandler.ListRoles)

			adminGroup.GET("/divisions", adminHandler.ListDivisions)
			adminGroup.POST("/divisions", adminHandler.CreateDivision)
			adminGroup.PUT("/divisions/:id", adminHandler.UpdateDivision)
			adminGroup.PATCH("/divisions/:id/status", adminHandler.UpdateDivisionStatus)

			adminGroup.GET("/work-years", adminHandler.ListWorkYears)
			adminGroup.POST("/work-years", adminHandler.CreateWorkYear)
			adminGroup.PATCH("/work-years/:id/activate", adminHandler.ActivateWorkYear)

			adminGroup.GET("/users", adminHandler.ListUsers)
			adminGroup.POST("/users", adminHandler.CreateUser)
			adminGroup.PUT("/users/:id", adminHandler.UpdateUser)
			adminGroup.PATCH("/users/:id/status", adminHandler.UpdateUserStatus)
			adminGroup.PATCH("/users/:id/reset-password", adminHandler.ResetUserPassword)
		}

		programsGroup := api.Group("/programs")
		programsGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		{
			programsGroup.GET("/references", programHandler.GetReferences)
			programsGroup.GET("", programHandler.ListPrograms)
			programsGroup.GET("/:id", programHandler.GetProgram)

			programsGroup.POST("", middleware.RequireRoles("admin", "divisi", "keimaman"), programHandler.CreateProgram)
			programsGroup.PUT("/:id", middleware.RequireRoles("admin", "divisi", "keimaman"), programHandler.UpdateProgram)
			programsGroup.DELETE("/:id", middleware.RequireRoles("admin", "divisi", "keimaman"), programHandler.DeleteProgram)
			programsGroup.PATCH("/:id/submit", middleware.RequireRoles("admin", "divisi", "keimaman"), programHandler.SubmitProgram)
			programsGroup.PATCH("/:id/archive", middleware.RequireRoles("admin"), programHandler.ArchiveProgram)

			programsGroup.GET("/:id/approvals", approvalHandler.ListProgramApprovals)
			programsGroup.POST("/:id/approvals", middleware.RequireRoles("keimaman", "admin"), approvalHandler.DecideProgram)

			programsGroup.GET("/:id/budget-reviews", financeHandler.ListProgramReviews)
			programsGroup.POST("/:id/budget-reviews", middleware.RequireRoles("keuangan", "admin"), financeHandler.CreateBudgetReview)

			programsGroup.GET("/:id/budget-revisions", budgetRevisionHandler.ListProgramRevisions)
			programsGroup.POST("/:id/budget-revisions", middleware.RequireRoles("admin", "divisi"), budgetRevisionHandler.CreateRevision)

			programsGroup.GET("/:id/budget-summary", financeHandler.GetProgramBudgetSummary)
			programsGroup.GET("/:id/budget-transactions", financeHandler.ListProgramTransactions)
			programsGroup.POST("/:id/budget-transactions", middleware.RequireRoles("keuangan", "admin"), financeHandler.CreateTransaction)

			programsGroup.GET("/:id/progress", monitoringHandler.ListProgramProgress)
			programsGroup.POST("/:id/progress", middleware.RequireRoles("admin", "divisi"), monitoringHandler.CreateProgress)

			programsGroup.GET("/:id/evaluation", monitoringHandler.GetProgramEvaluation)
			programsGroup.POST("/:id/evaluation", middleware.RequireRoles("keimaman", "admin", "divisi"), monitoringHandler.CreateEvaluation)
			programsGroup.PUT("/:id/evaluation", middleware.RequireRoles("keimaman", "admin", "divisi"), monitoringHandler.UpdateEvaluation)
		}

		approvalsGroup := api.Group("/approvals")
		approvalsGroup.Use(middleware.RequireAuth(cfg.JWTSecret), middleware.RequireRoles("keimaman", "admin"))
		{
			approvalsGroup.GET("/pending", approvalHandler.ListPendingPrograms)
			approvalsGroup.GET("/history", approvalHandler.ListApprovalHistory)
		}

		financeGroup := api.Group("/finance")
		financeGroup.Use(middleware.RequireAuth(cfg.JWTSecret), middleware.RequireRoles("keuangan", "admin"))
		{
			financeGroup.GET("/reviews/queue", financeHandler.ListReviewQueue)
			financeGroup.GET("/reviews", financeHandler.ListAllReviews)

			financeGroup.GET("/realizations/overview", financeHandler.ListRealizationOverview)
			financeGroup.GET("/transactions", financeHandler.ListAllTransactions)
			financeGroup.PUT("/transactions/:txId", financeHandler.UpdateTransaction)
			financeGroup.DELETE("/transactions/:txId", financeHandler.DeleteTransaction)
		}

		revisionsGroup := api.Group("/budget-revisions")
		revisionsGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		{
			revisionsGroup.GET("", budgetRevisionHandler.ListRevisions)
			revisionsGroup.GET("/pending", middleware.RequireRoles("keimaman", "keuangan", "admin"), budgetRevisionHandler.ListPendingRevisions)
			revisionsGroup.GET("/:id", budgetRevisionHandler.GetRevision)
			revisionsGroup.DELETE("/:id", middleware.RequireRoles("admin", "divisi"), budgetRevisionHandler.DeleteRevision)

			revisionsGroup.POST("/:id/reviews", middleware.RequireRoles("keuangan", "admin"), financeHandler.CreateBudgetRevisionReview)
			revisionsGroup.POST("/:id/approvals", middleware.RequireRoles("keimaman", "admin"), budgetRevisionHandler.DecideRevision)
		}

		monitoringGroup := api.Group("/monitoring")
		monitoringGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		{
			monitoringGroup.GET("/overview", monitoringHandler.ListMonitoringOverview)
			monitoringGroup.GET("/evaluations", monitoringHandler.ListEvaluations)
			monitoringGroup.DELETE("/progress/:progressId", middleware.RequireRoles("admin", "divisi"), monitoringHandler.DeleteProgress)
		}

		dashboardGroup := api.Group("/dashboard")
		dashboardGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		{
			dashboardGroup.GET("/executive", dashboardHandler.GetExecutiveSummary)
		}

		auditGroup := api.Group("/audit-logs")
		auditGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		auditGroup.Use(middleware.RequireRoles("admin"))
		{
			auditGroup.GET("", dashboardHandler.ListAuditLogs)
		}

		reportsGroup := api.Group("/reports")
		reportsGroup.Use(middleware.RequireAuth(cfg.JWTSecret))
		{
			reportsGroup.GET("/programs", reportsHandler.GetProgramsReport)
			reportsGroup.GET("/budgets", reportsHandler.GetBudgetsReport)
			reportsGroup.GET("/realizations", reportsHandler.GetRealizationsReport)
			reportsGroup.GET("/evaluations", reportsHandler.GetEvaluationsReport)
			reportsGroup.GET("/annual-summary", middleware.RequireRoles("admin", "keimaman", "keuangan"), reportsHandler.GetAnnualSummaryReport)
		}
	}

	return r, loginRateLimiter
}

func main() {
	cfg := config.Load()
	db := database.Connect(cfg.DatabaseURL, cfg.AppEnv)

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	r, loginRateLimiter := newRouter(db, cfg)
	defer loginRateLimiter.Stop()

	log.Printf("Server API berjalan di http://localhost:%s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatalf("Gagal menjalankan server: %v", err)
	}
}
