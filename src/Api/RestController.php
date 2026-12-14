<?php
/**
 * The plugin's REST namespace and the builder's main routes.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api;
defined( 'ABSPATH' ) || exit;
use Blakol\Configurator\Api\Sanitizer\ConditionSanitizer;
use Blakol\Configurator\Api\Sanitizer\PricingSanitizer;
use Blakol\Configurator\Api\Schema\AssignmentSchema;
use Blakol\Configurator\Api\Schema\FieldSchema;
use Blakol\Configurator\Api\Schema\FormSchema;
use Blakol\Configurator\Api\Schema\StepSchema;
use Blakol\Configurator\Database\Repository\AssignmentRepository;
use Blakol\Configurator\FieldTypes\Free\CheckboxGroupField;
use Blakol\Configurator\FieldTypes\Free\DateField;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Database\Repository\StepRepository;
use Blakol\Configurator\Domain\Assignment;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\Domain\Step;
use Blakol\Configurator\DisplayMode\Registry as DisplayModeRegistry;
use Blakol\Configurator\Forms\FormLock;
use Blakol\Configurator\FieldTypes\Free\FileUploadField;
use Blakol\Configurator\FieldTypes\Registry as FieldTypeRegistry;
use Blakol\Configurator\FieldTypes\UploadFieldType;
use Blakol\Configurator\Helpers\ExtensionKeys;
use Blakol\Configurator\Helpers\FormPriority;
use Blakol\Configurator\Settings\SettingsRepository;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
final class RestController {
	public const NAMESPACE = 'blakol-cfw/v1';
	private const DISPLAY_MODES = [
		Form::DISPLAY_EMBEDDED,
		Form::DISPLAY_MODAL,
		Form::DISPLAY_DRAWER,
		Form::DISPLAY_FULLPAGE,
		Form::DISPLAY_MULTISTEP,
	];
	private const STATUSES = [
		Form::STATUS_DRAFT,
		Form::STATUS_ACTIVE,
		Form::STATUS_ARCHIVED,
	];
	private const RATE_LIMIT_MAX    = 120;
	private const RATE_LIMIT_WINDOW = 60;
	private static ?array $held_announcements = null;
	public static function hold_form_saved(): void {
		self::$held_announcements = [];
	}
	public static function release_form_saved( bool $fire ): void {
		$held                     = self::$held_announcements ?? [];
		self::$held_announcements = null;
		if ( ! $fire ) {
			return;
		}
		foreach ( array_keys( $held ) as $form_id ) {
			do_action( 'blakol_cfw_form_saved', $form_id );
		}
	}
	private static function announce_form_saved( int $form_id ): void {
		if ( null !== self::$held_announcements ) {
			self::$held_announcements[ $form_id ] = true;
			return;
		}
		do_action( 'blakol_cfw_form_saved', $form_id );
	}
	private FormRepository $forms;
	private FieldRepository $fields;
	private AssignmentRepository $assignments;
	private StepRepository $steps;
	private SettingsRepository $settings;
	private ConditionSanitizer $condition_sanitizer;
	private PricingSanitizer $pricing_sanitizer;
	private ?FormLock $lock;
	private ?FieldTypeRegistry $field_types;
	private ?DisplayModeRegistry $display_modes;
	public function __construct(
		FormRepository $forms,
		FieldRepository $fields,
		AssignmentRepository $assignments,
		StepRepository $steps,
		SettingsRepository $settings,
		ConditionSanitizer $condition_sanitizer,
		PricingSanitizer $pricing_sanitizer,
		?FormLock $lock = null,
		?FieldTypeRegistry $field_types = null,
		?DisplayModeRegistry $display_modes = null
	) {
		$this->field_types         = $field_types;
		$this->display_modes       = $display_modes;
		$this->lock                = $lock;
		$this->forms               = $forms;
		$this->settings            = $settings;
		$this->condition_sanitizer = $condition_sanitizer;
		$this->pricing_sanitizer   = $pricing_sanitizer;
		$this->fields              = $fields;
		$this->assignments         = $assignments;
		$this->steps               = $steps;
	}
	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'register_routes' ] );
	}
	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/forms',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'list_forms' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => [
						'left' => [
							'type'    => 'string',
							'default' => '',
						],
					],
				],
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'create_form' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FormSchema::create_args(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'get_form' ],
					'permission_callback' => [ $this, 'permission_public_read' ],
					'args'                => FormSchema::id_arg(),
				],
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'update_form' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FormSchema::update_args(),
				],
				[
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => [ $this, 'delete_form' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FormSchema::id_arg(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)/fields',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'list_fields' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FieldSchema::form_id_arg(),
				],
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'create_field' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FieldSchema::create_args(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/fields/(?P<id>[\d]+)',
			[
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'update_field' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FieldSchema::update_args(),
				],
				[
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => [ $this, 'delete_field' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => FieldSchema::id_arg(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)/steps',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'list_steps' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => StepSchema::form_id_arg(),
				],
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'create_step' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => StepSchema::create_args(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/steps/(?P<id>[\d]+)',
			[
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'update_step' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => StepSchema::update_args(),
				],
				[
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => [ $this, 'delete_step' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => StepSchema::id_arg(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)/assignments',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'list_form_assignments' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => AssignmentSchema::form_id_arg(),
				],
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'create_assignment' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => AssignmentSchema::create_args(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/assignments/(?P<id>[\d]+)',
			[
				[
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => [ $this, 'delete_assignment' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => AssignmentSchema::id_arg(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)/conflicts',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'get_form_conflicts' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => AssignmentSchema::form_id_arg(),
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/terms',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'list_terms' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/upload-check',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'check_upload_dir' ],
					'permission_callback' => [ $this, 'permission_manage_woocommerce' ],
					'args'                => [
						'dir' => [
							'type'              => 'string',
							'required'          => false,
							'sanitize_callback' => 'sanitize_text_field',
						],
					],
				],
			]
		);
		register_rest_route(
			self::NAMESPACE,
			'/forms/(?P<id>[\d]+)/upload',
			[
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'upload_files' ],
					'permission_callback' => [ $this, 'permission_public_upload' ],
					'args'                => [
						'field_key' => [
							'required'          => true,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						],
					],
				],
			]
		);
	}
	public function permission_manage_woocommerce( WP_REST_Request $request ): bool {
		unset( $request );
		return current_user_can( 'manage_woocommerce' );
	}
	public function permission_public_read( WP_REST_Request $request ) {
		if ( current_user_can( 'manage_woocommerce' ) ) {
			return true;
		}
		return $this->throttle( $request );
	}
	public function permission_public_upload( WP_REST_Request $request ) {
		$nonce = (string) $request->get_header( 'X-WP-Nonce' );
		if ( '' === $nonce ) {
			$nonce = (string) $request->get_param( '_wpnonce' );
		}
		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new WP_Error(
				'blakol_cfw_upload_bad_nonce',
				__( 'Your session has expired. Please refresh the page and try again.', 'blakol-configurator' ),
				[ 'status' => 403 ]
			);
		}
		if ( current_user_can( 'manage_woocommerce' ) ) {
			return true;
		}
		return $this->throttle( $request );
	}
	private function throttle( WP_REST_Request $request ) {
		$ip = isset( $_SERVER['REMOTE_ADDR'] )
			? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) )
			: 'unknown';
		$bucket = (string) $request->get_route();
		$key    = 'blakol_cfw_rl_' . substr( hash( 'sha256', $ip . '|' . $bucket ), 0, 24 );
		$count = (int) get_transient( $key );
		if ( $count >= self::RATE_LIMIT_MAX ) {
			return new WP_Error(
				'blakol_cfw_rate_limited',
				__( 'Too many requests. Please slow down and try again shortly.', 'blakol-configurator' ),
				[ 'status' => 429 ]
			);
		}
		set_transient( $key, $count + 1, self::RATE_LIMIT_WINDOW );
		return true;
	}
	public function list_forms( WP_REST_Request $request ): WP_REST_Response {
		$forms = $this->forms->all();
		$left  = FormLock::left_windows( $request->get_param( 'left' ) );
		$user  = get_current_user_id();
		$payload = [];
		foreach ( $forms as $form ) {
			$row = $this->summarise_form( $form );
			$analysis                    = $this->assignments->analyse_form_conflicts( (int) $form->id() );
			$row['winsCount']            = (int) $analysis['wins_count'];
			$row['assignedProductCount'] = (int) $analysis['assigned_product_count'];
			$editing          = null === $this->lock ? null : $this->lock->holder( (int) $form->id(), $user, $left );
			$row['editingBy'] = null === $editing ? null : $this->lock->describe( $editing );
			$payload[]        = $row;
		}
		return new WP_REST_Response( $payload, 200 );
	}
	public function create_form( WP_REST_Request $request ) {
		$name = trim( (string) $request->get_param( 'name' ) );
		if ( '' === $name ) {
			return new WP_Error(
				'blakol_cfw_form_name_required',
				__( 'A FORM name is required.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$display_mode = (string) $request->get_param( 'display_mode' );
		if ( '' === $display_mode ) {
			$display_mode = $this->settings->default_display_mode();
		}
		$refused = $this->display_mode_refusal( $display_mode );
		if ( null !== $refused ) {
			return $refused;
		}
		$raw_slug = (string) $request->get_param( 'slug' );
		$slug     = $this->resolve_unique_slug( $raw_slug, $name );
		$author_id = get_current_user_id();
		$form = Form::create( $name, $slug, $author_id > 0 ? $author_id : null )
			->with_status( Form::STATUS_ACTIVE )
			->with_display_mode( $display_mode );
		$new_id = $this->forms->save( $form );
		$saved = $this->forms->find( $new_id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_form_create_failed',
				__( 'Failed to create the FORM. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		do_action( 'blakol_cfw_form_saved', $new_id );
		return new WP_REST_Response( $this->summarise_form( $saved ), 201 );
	}
	public function get_form( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$form = $this->forms->find( $id );
		if (
			null === $form
			|| (
				Form::STATUS_ACTIVE !== $form->status()
				&& ! current_user_can( 'manage_woocommerce' )
			)
		) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$payload = $this->detail_form( $form );
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			unset( $payload['authorId'] );
		}
		return new WP_REST_Response( $payload, 200 );
	}
	public function delete_form( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$form = $this->forms->find( $id );
		if ( null === $form ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		do_action( 'blakol_cfw_before_delete_form', $id );
		foreach ( $this->fields->find_by_form( $id ) as $field ) {
			$field_id = $field->id();
			if ( null !== $field_id ) {
				$this->fields->delete( $field_id );
			}
		}
		foreach ( $this->assignments->assignments_for_form( $id ) as $assignment ) {
			$assignment_id = $assignment->id();
			if ( null !== $assignment_id ) {
				$this->assignments->unassign( $assignment_id );
			}
		}
		foreach ( $this->steps->find_by_form( $id ) as $step ) {
			$step_id = $step->id();
			if ( null !== $step_id ) {
				$this->steps->delete( $step_id );
			}
		}
		$deleted = $this->forms->delete( $id );
		return new WP_REST_Response( [ 'deleted' => $deleted ], 200 );
	}
	public function list_fields( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		if ( null === $this->forms->find( $form_id ) ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$top_level = $this->fields->find_by_form( $form_id );
		$has_section = false;
		foreach ( $top_level as $field ) {
			if ( 'section' === $field->field_type() ) {
				$has_section = true;
				break;
			}
		}
		$children_by_parent = [];
		if ( $has_section ) {
			foreach ( $this->fields->find_children_by_form( $form_id ) as $child ) {
				$parent_id = (int) $child->parent_field_id();
				if ( ! isset( $children_by_parent[ $parent_id ] ) ) {
					$children_by_parent[ $parent_id ] = [];
				}
				$children_by_parent[ $parent_id ][] = $child;
			}
		}
		$payload = [];
		foreach ( $top_level as $field ) {
			$payload[] = $this->field_response( $field );
			if ( 'section' !== $field->field_type() ) {
				continue;
			}
			$section_id = (int) $field->id();
			if ( isset( $children_by_parent[ $section_id ] ) ) {
				foreach ( $children_by_parent[ $section_id ] as $child ) {
					$payload[] = $this->field_response( $child );
				}
			}
		}
		return new WP_REST_Response( $payload, 200 );
	}
	public function create_field( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		if ( null === $this->forms->find( $form_id ) ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$key  = (string) $request->get_param( 'key' );
		$type = (string) $request->get_param( 'type' );
		if ( '' === $key || '' === $type ) {
			return new WP_Error(
				'blakol_cfw_field_invalid',
				__( 'A field key and type are required.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		if ( null !== $this->fields->find_by_key( $form_id, $key ) ) {
			return new WP_Error(
				'blakol_cfw_field_key_taken',
				__( 'A field with that key already exists in this FORM.', 'blakol-configurator' ),
				[ 'status' => 409 ]
			);
		}
		$refused = $this->field_type_refusal( $type );
		if ( null !== $refused ) {
			return $refused;
		}
		$field = Field::create( $form_id, $key, $type )
			->with_label( $this->nullable_string( $request->get_param( 'label' ) ) )
			->with_placeholder( $this->nullable_string( $request->get_param( 'placeholder' ) ) )
			->with_help_text( $this->nullable_string( $request->get_param( 'help_text' ) ) )
			->with_is_required( (bool) $request->get_param( 'required' ) )
			->with_sort_order( (int) $request->get_param( 'sort_order' ) );
		$step_id = $request->get_param( 'step_id' );
		if ( null !== $step_id ) {
			$sid   = (int) $step_id;
			$field = $field->with_step_id( $sid > 0 ? $sid : null );
		}
		$parent_field_id = $request->get_param( 'parent_field_id' );
		if ( null !== $parent_field_id ) {
			$pid = (int) $parent_field_id;
			if ( $pid > 0 ) {
				$invalid = $this->invalid_section_parent( $pid, $form_id, $type );
				if ( is_wp_error( $invalid ) ) {
					return $invalid;
				}
				$field = $field->with_parent_field_id( $pid );
			} else {
				$field = $field->with_parent_field_id( null );
			}
		}
		$config = $request->get_param( 'config' );
		if ( is_array( $config ) ) {
			$field = $field->with_config( $this->sanitize_field_config( $config, $type ) );
		}
		$pricing = $request->get_param( 'pricing' );
		if ( is_array( $pricing ) ) {
			$field = $field->with_pricing( $this->pricing_sanitizer->sanitize( $pricing, $type ) );
		}
		$conditions = $request->get_param( 'conditions' );
		if ( is_array( $conditions ) ) {
			$clean = $this->condition_sanitizer->sanitize(
				$conditions,
				$form_id,
				$field->field_key(),
				$field->sort_order()
			);
			if ( is_wp_error( $clean ) ) {
				return $clean;
			}
			$field = $field->with_conditions( $clean );
		}
		$new_id = $this->fields->save( $field );
		$saved  = $this->fields->find( $new_id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_field_create_failed',
				__( 'Failed to create the field. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		self::announce_form_saved( $form_id );
		return new WP_REST_Response( $this->field_response( $saved ), 201 );
	}
	private function field_type_refusal( string $type ): ?WP_Error {
		if ( null === $this->field_types || $this->field_types->has( $type ) ) {
			return null;
		}
		return new WP_Error(
			'blakol_cfw_unknown_field_type',
			__( 'That field type is not available on this site.', 'blakol-configurator' ),
			[ 'status' => 400 ]
		);
	}
	private function display_mode_refusal( string $mode ): ?WP_Error {
		$available = in_array( $mode, self::DISPLAY_MODES, true )
			&& (
				Form::DISPLAY_MULTISTEP === $mode
				|| Form::DISPLAY_EMBEDDED === $mode
				|| ( null !== $this->display_modes && $this->display_modes->has( $mode ) )
			);
		if ( $available ) {
			return null;
		}
		return new WP_Error(
			'blakol_cfw_invalid_display_mode',
			__( 'The selected display mode is not available on this site.', 'blakol-configurator' ),
			[ 'status' => 400 ]
		);
	}
	private static function keep_extension_config( array $clean, array $stored ): array {
		foreach ( ExtensionKeys::of( ExtensionKeys::CONFIG ) as $key ) {
			unset( $clean[ $key ] );
			if ( array_key_exists( $key, $stored ) ) {
				$clean[ $key ] = $stored[ $key ];
			}
		}
		if ( ! isset( $clean['options'] ) || ! is_array( $clean['options'] ) ) {
			return $clean;
		}
		$by_value = array();
		foreach ( ( is_array( $stored['options'] ?? null ) ? $stored['options'] : array() ) as $row ) {
			if ( is_array( $row ) && isset( $row['value'] ) && is_scalar( $row['value'] ) ) {
				$by_value[ (string) $row['value'] ] = $row;
			}
		}
		foreach ( $clean['options'] as $i => $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$old = isset( $row['value'] ) && is_scalar( $row['value'] ) ? ( $by_value[ (string) $row['value'] ] ?? array() ) : array();
			foreach ( ExtensionKeys::of( ExtensionKeys::CONFIG_OPTION ) as $key ) {
				unset( $clean['options'][ $i ][ $key ] );
				if ( array_key_exists( $key, $old ) ) {
					$clean['options'][ $i ][ $key ] = $old[ $key ];
				}
			}
		}
		return $clean;
	}
	public function update_field( WP_REST_Request $request ) {
		$id    = (int) $request->get_param( 'id' );
		$field = $this->fields->find( $id );
		if ( null === $field ) {
			return new WP_Error(
				'blakol_cfw_field_not_found',
				__( 'Field not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$before = $field;
		if ( null !== $request->get_param( 'key' ) ) {
			$new_key = (string) $request->get_param( 'key' );
			if ( '' === $new_key ) {
				return new WP_Error(
					'blakol_cfw_field_invalid',
					__( 'A field key is required.', 'blakol-configurator' ),
					[ 'status' => 400 ]
				);
			}
			$existing = $this->fields->find_by_key( $field->form_id(), $new_key );
			if ( null !== $existing && $existing->id() !== $field->id() ) {
				return new WP_Error(
					'blakol_cfw_field_key_taken',
					__( 'A field with that key already exists in this FORM.', 'blakol-configurator' ),
					[ 'status' => 409 ]
				);
			}
			$field = $field->with_field_key( $new_key );
		}
		if ( null !== $request->get_param( 'type' ) ) {
			$type = (string) $request->get_param( 'type' );
			if ( '' !== $type && $type !== $before->field_type() ) {
				$refused = $this->field_type_refusal( $type );
				if ( null !== $refused ) {
					return $refused;
				}
			}
			if ( '' !== $type ) {
				$field = $field->with_field_type( $type );
			}
		}
		if ( null !== $request->get_param( 'label' ) ) {
			$field = $field->with_label( $this->nullable_string( $request->get_param( 'label' ) ) );
		}
		if ( null !== $request->get_param( 'placeholder' ) ) {
			$field = $field->with_placeholder( $this->nullable_string( $request->get_param( 'placeholder' ) ) );
		}
		if ( null !== $request->get_param( 'help_text' ) ) {
			$field = $field->with_help_text( $this->nullable_string( $request->get_param( 'help_text' ) ) );
		}
		if ( null !== $request->get_param( 'required' ) ) {
			$field = $field->with_is_required( (bool) $request->get_param( 'required' ) );
		}
		if ( null !== $request->get_param( 'sort_order' ) ) {
			$field = $field->with_sort_order( (int) $request->get_param( 'sort_order' ) );
		}
		if ( $request->has_param( 'step_id' ) ) {
			$raw   = $request->get_param( 'step_id' );
			$sid   = is_numeric( $raw ) ? (int) $raw : 0;
			$field = $field->with_step_id( $sid > 0 ? $sid : null );
		}
		if ( $request->has_param( 'parent_field_id' ) ) {
			$raw = $request->get_param( 'parent_field_id' );
			$pid = is_numeric( $raw ) ? (int) $raw : 0;
			if ( $pid > 0 ) {
				$invalid = $this->invalid_section_parent(
					$pid,
					$field->form_id(),
					$field->field_type(),
					$field->id()
				);
				if ( is_wp_error( $invalid ) ) {
					return $invalid;
				}
				$field = $field->with_parent_field_id( $pid );
			} else {
				$field = $field->with_parent_field_id( null );
			}
		}
		$config = $request->get_param( 'config' );
		if ( is_array( $config ) ) {
			$field = $field->with_config( $this->sanitize_field_config( $config, $field->field_type(), $before->config() ) );
		}
		if ( $request->has_param( 'pricing' ) ) {
			$pricing = $request->get_param( 'pricing' );
			if ( is_array( $pricing ) ) {
				$clean = $this->pricing_sanitizer->sanitize_supported( $pricing, $field->field_type() );
				$field = $field->with_pricing( $clean ?? $before->pricing() );
			} else {
				$field = $field->with_pricing( null );
			}
		}
		if ( $request->has_param( 'conditions' ) ) {
			$conditions = $request->get_param( 'conditions' );
			if ( is_array( $conditions ) ) {
				$clean = $this->condition_sanitizer->sanitize(
					$conditions,
					$field->form_id(),
					$field->field_key(),
					$field->sort_order()
				);
				if ( is_wp_error( $clean ) && ConditionSanitizer::UNSUPPORTED === $clean->get_error_code() ) {
					$field = $field->with_conditions( $before->conditions() );
				} elseif ( is_wp_error( $clean ) ) {
					return $clean;
				} else {
					$field = $field->with_conditions( $clean );
				}
			} else {
				$field = $field->with_conditions( null );
			}
		}
		$this->fields->save( $field );
		$saved = $this->fields->find( $id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_field_update_failed',
				__( 'Failed to save the field. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		self::announce_form_saved( $saved->form_id() );
		return new WP_REST_Response( $this->field_response( $saved ), 200 );
	}
	public function delete_field( WP_REST_Request $request ) {
		$id    = (int) $request->get_param( 'id' );
		$field = $this->fields->find( $id );
		if ( null === $field ) {
			return new WP_Error(
				'blakol_cfw_field_not_found',
				__( 'Field not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$form_id = $field->form_id();
		if ( 'section' === $field->field_type() ) {
			$this->fields->unparent_children( $id );
		}
		$deleted = $this->fields->delete( $id );
		if ( $deleted ) {
			self::announce_form_saved( $form_id );
		}
		return new WP_REST_Response( [ 'deleted' => $deleted ], 200 );
	}
	public function upload_files( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		$form    = $this->forms->find( $form_id );
		if (
			null === $form
			|| ( Form::STATUS_ACTIVE !== $form->status() && ! current_user_can( 'manage_woocommerce' ) )
		) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$field_key = (string) $request->get_param( 'field_key' );
		$field     = '' === $field_key ? null : $this->fields->find_by_key( $form_id, $field_key );
		if ( null === $field ) {
			return new WP_Error(
				'blakol_cfw_field_not_found',
				__( 'Field not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$uploads = null === $this->field_types ? null : $this->field_types->get( $field->field_type() );
		if ( ! $uploads instanceof UploadFieldType ) {
			return new WP_Error(
				'blakol_cfw_not_upload_field',
				__( 'This field does not accept file uploads.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$config    = $field->config();
		$subfolder = FileUploadField::sanitize_subfolder(
			isset( $config['upload_dir'] ) && is_string( $config['upload_dir'] ) ? $config['upload_dir'] : ''
		);
		$max_count = $uploads->upload_limit( $field );
		$files = $this->normalize_uploaded_files( (array) $request->get_file_params(), $field_key );
		if ( empty( $files ) ) {
			return new WP_Error(
				'blakol_cfw_no_file',
				__( 'No file was received. Please choose a file and try again.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		if ( count( $files ) > $max_count ) {
			return new WP_Error(
				'blakol_cfw_too_many_files',
				sprintf(
					/* translators: %d: maximum number of files this field accepts. */
					_n(
						'This field accepts at most %d file.',
						'This field accepts at most %d files.',
						$max_count,
						'blakol-configurator'
					),
					$max_count
				),
				[ 'status' => 400 ]
			);
		}
		foreach ( $files as $file ) {
			$valid = $uploads->check_upload( $file, $field );
			if ( is_wp_error( $valid ) ) {
				return new WP_Error( $valid->get_error_code(), $valid->get_error_message(), [ 'status' => 400 ] );
			}
		}
		$max_total = $uploads->upload_total_bytes( $field );
		if ( $max_total > 0 ) {
			$batch = 0;
			foreach ( $files as $file ) {
				$batch += isset( $file['tmp_name'] ) && is_string( $file['tmp_name'] ) && is_file( $file['tmp_name'] )
					? (int) filesize( $file['tmp_name'] )
					: 0;
			}
			if ( $batch > $max_total ) {
				return new WP_Error(
					'blakol_cfw_files_too_large_total',
					sprintf(
						/* translators: %s: human-readable size limit, e.g. "100 MB". */
						__( 'The files together must be %s or smaller.', 'blakol-configurator' ),
						size_format( $max_total )
					),
					[ 'status' => 400 ]
				);
			}
		}
		$uid    = get_current_user_id();
		$uid    = $uid > 0 ? $uid : null;
		$stored = [];
		foreach ( $files as $file ) {
			$result = $uploads->store_upload( $file, $field, $uid, $subfolder );
			if ( is_wp_error( $result ) ) {
				return new WP_Error( $result->get_error_code(), $result->get_error_message(), [ 'status' => 400 ] );
			}
			$stored[] = [
				'url'  => $result['url'],
				'name' => $result['name'],
			];
		}
		return new WP_REST_Response( [ 'files' => $stored ], 201 );
	}
	private function normalize_uploaded_files( array $file_params, string $field_key ): array {
		$entry = null;
		foreach ( [ 'files', 'file', 'blakol_cfw_file_' . $field_key ] as $name ) {
			if ( isset( $file_params[ $name ] ) && is_array( $file_params[ $name ] ) ) {
				$entry = $file_params[ $name ];
				break;
			}
		}
		if ( null === $entry || ! isset( $entry['name'] ) ) {
			return [];
		}
		if ( ! is_array( $entry['name'] ) ) {
			$err = isset( $entry['error'] ) ? (int) $entry['error'] : UPLOAD_ERR_NO_FILE;
			return UPLOAD_ERR_NO_FILE === $err ? [] : [ $entry ];
		}
		$out = [];
		foreach ( array_keys( $entry['name'] ) as $i ) {
			$err = isset( $entry['error'][ $i ] ) ? (int) $entry['error'][ $i ] : UPLOAD_ERR_NO_FILE;
			if ( UPLOAD_ERR_NO_FILE === $err ) {
				continue;
			}
			$out[] = [
				'name'     => $entry['name'][ $i ] ?? '',
				'type'     => $entry['type'][ $i ] ?? '',
				'tmp_name' => $entry['tmp_name'][ $i ] ?? '',
				'error'    => $err,
				'size'     => $entry['size'][ $i ] ?? 0,
			];
		}
		return $out;
	}
	public function check_upload_dir( WP_REST_Request $request ): WP_REST_Response {
		$dir = (string) $request->get_param( 'dir' );
		return new WP_REST_Response( FileUploadField::probe_writable( $dir ), 200 );
	}
	public function list_steps( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		if ( null === $this->forms->find( $form_id ) ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$payload = array_map(
			[ $this, 'step_response' ],
			$this->steps->find_by_form( $form_id )
		);
		return new WP_REST_Response( $payload, 200 );
	}
	public function create_step( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		if ( null === $this->forms->find( $form_id ) ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$key = sanitize_key( (string) $request->get_param( 'step_key' ) );
		if ( '' === $key ) {
			$key = 'step_' . (string) wp_rand( 100000, 999999 );
		}
		$step = Step::create( $form_id, $key )
			->with_title( $this->nullable_string( $request->get_param( 'title' ) ) )
			->with_description( $this->nullable_string( $request->get_param( 'description' ) ) )
			->with_nav_label( $this->nullable_string( $request->get_param( 'nav_label' ) ) )
			->with_sort_order( (int) $request->get_param( 'sort_order' ) );
		$step = $this->filter_step( $step, $request );
		if ( $step instanceof WP_Error ) {
			return $step;
		}
		$new_id = $this->steps->save( $step );
		$saved  = $this->steps->find( $new_id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_step_create_failed',
				__( 'Failed to create the step. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		self::announce_form_saved( $form_id );
		return new WP_REST_Response( $this->step_response( $saved ), 201 );
	}
	public function update_step( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$step = $this->steps->find( $id );
		if ( null === $step ) {
			return new WP_Error(
				'blakol_cfw_step_not_found',
				__( 'Step not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		if ( null !== $request->get_param( 'step_key' ) ) {
			$new_key = sanitize_key( (string) $request->get_param( 'step_key' ) );
			if ( '' !== $new_key ) {
				$step = $step->with_step_key( $new_key );
			}
		}
		if ( null !== $request->get_param( 'title' ) ) {
			$step = $step->with_title( $this->nullable_string( $request->get_param( 'title' ) ) );
		}
		if ( null !== $request->get_param( 'description' ) ) {
			$step = $step->with_description( $this->nullable_string( $request->get_param( 'description' ) ) );
		}
		if ( null !== $request->get_param( 'nav_label' ) ) {
			$step = $step->with_nav_label( $this->nullable_string( $request->get_param( 'nav_label' ) ) );
		}
		if ( null !== $request->get_param( 'sort_order' ) ) {
			$step = $step->with_sort_order( (int) $request->get_param( 'sort_order' ) );
		}
		$step = $this->filter_step( $step, $request );
		if ( $step instanceof WP_Error ) {
			return $step;
		}
		$this->steps->save( $step );
		$saved = $this->steps->find( $id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_step_update_failed',
				__( 'Failed to save the step. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		self::announce_form_saved( $saved->form_id() );
		return new WP_REST_Response( $this->step_response( $saved ), 200 );
	}
	public function delete_step( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$step = $this->steps->find( $id );
		if ( null === $step ) {
			return new WP_Error(
				'blakol_cfw_step_not_found',
				__( 'Step not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$form_id  = $step->form_id();
		$step_key = $step->step_key();
		$deleted  = $this->steps->delete( $id );
		if ( $deleted ) {
			do_action( 'blakol_cfw_rest_step_deleted', $form_id, $step_key );
			self::announce_form_saved( $form_id );
		}
		return new WP_REST_Response( [ 'deleted' => $deleted ], 200 );
	}
	private function filter_step( Step $step, WP_REST_Request $request ) {
		$filtered = apply_filters( 'blakol_cfw_rest_step', $step, $request );
		if ( $filtered instanceof Step || $filtered instanceof WP_Error ) {
			return $filtered;
		}
		return $step;
	}
	public function create_assignment( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		$form    = $this->forms->find( $form_id );
		if ( null === $form ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$object_type = (string) $request->get_param( 'object_type' );
		$raw_oid     = $request->get_param( 'object_id' );
		$object_id   = ( null === $raw_oid || '' === $raw_oid ) ? null : absint( $raw_oid );
		$raw_priority = $request->get_param( 'priority' );
		$priority     = ( null === $raw_priority || '' === $raw_priority )
			? FormPriority::default_for_new( $form )
			: max( FormPriority::MIN, (int) $raw_priority );
		$allowed_types = [
			Assignment::OBJECT_PRODUCT,
			Assignment::OBJECT_CATEGORY,
			Assignment::OBJECT_TAG,
			Assignment::OBJECT_ALL,
		];
		if ( ! in_array( $object_type, $allowed_types, true ) ) {
			return new WP_Error(
				'blakol_cfw_assignment_invalid',
				__( 'Unknown assignment target type.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		if ( Assignment::OBJECT_ALL === $object_type ) {
			$object_id = null;
		} elseif ( null === $object_id || $object_id <= 0 ) {
			return new WP_Error(
				'blakol_cfw_assignment_invalid',
				__( 'A target id is required for product, category, and tag assignments.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$new_id = $this->assignments->assign( $form_id, $object_type, $object_id, $priority );
		$saved  = $this->assignments->find( $new_id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_assignment_create_failed',
				__( 'Failed to create the assignment. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		return new WP_REST_Response(
			[
				'id'         => (int) $saved->id(),
				'objectType' => $saved->object_type(),
				'objectId'   => $saved->object_id(),
				'label'      => $this->assignment_label( $saved ),
				'priority'   => $saved->priority(),
				'isEnabled'  => $saved->is_enabled(),
			],
			201
		);
	}
	public function delete_assignment( WP_REST_Request $request ) {
		$id = (int) $request->get_param( 'id' );
		if ( null === $this->assignments->find( $id ) ) {
			return new WP_Error(
				'blakol_cfw_assignment_not_found',
				__( 'Assignment not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$deleted = $this->assignments->unassign( $id );
		return new WP_REST_Response( [ 'deleted' => $deleted ], 200 );
	}
	public function update_form( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$form = $this->forms->find( $id );
		if ( null === $form ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		if ( null !== $request->get_param( 'name' ) ) {
			$name = trim( (string) $request->get_param( 'name' ) );
			if ( '' === $name ) {
				return new WP_Error(
					'blakol_cfw_form_name_required',
					__( 'A FORM name is required.', 'blakol-configurator' ),
					[ 'status' => 400 ]
				);
			}
			$form = $form->with_name( $name );
		}
		if ( null !== $request->get_param( 'status' ) ) {
			$status = (string) $request->get_param( 'status' );
			if ( ! in_array( $status, self::STATUSES, true ) ) {
				return new WP_Error(
					'blakol_cfw_invalid_status',
					__( 'Unknown FORM status.', 'blakol-configurator' ),
					[ 'status' => 400 ]
				);
			}
			$form = $form->with_status( $status );
		}
		if ( null !== $request->get_param( 'display_mode' ) ) {
			$display_mode = (string) $request->get_param( 'display_mode' );
			if ( $display_mode !== $form->display_mode() ) {
				$refused = $this->display_mode_refusal( $display_mode );
				if ( null !== $refused ) {
					return $refused;
				}
			}
			$form = $form->with_display_mode( $display_mode );
		}
		if ( null !== $request->get_param( 'slug' ) ) {
			$raw_slug = (string) $request->get_param( 'slug' );
			$slug     = $this->resolve_unique_slug( $raw_slug, $form->name(), $id );
			$form     = $form->with_slug( $slug );
		}
		$settings_param = $request->get_param( 'settings' );
		if ( is_array( $settings_param ) ) {
			$posted         = $this->sanitize_settings_html( $settings_param );
			$stored         = $form->settings();
			$settings_param = $posted;
			foreach ( ExtensionKeys::of( ExtensionKeys::SETTINGS ) as $key ) {
				if ( array_key_exists( $key, $stored ) ) {
					$settings_param[ $key ] = $stored[ $key ];
				} else {
					unset( $settings_param[ $key ] );
				}
			}
			$filtered = apply_filters( 'blakol_cfw_rest_form_settings', $settings_param, $stored, $id, $posted );
			if ( $filtered instanceof WP_Error ) {
				return $filtered;
			}
			if ( is_array( $filtered ) ) {
				$settings_param = $filtered;
			}
			$form = $form->with_settings( $settings_param );
		}
		$this->forms->save( $form );
		$saved = $this->forms->find( $id );
		if ( null === $saved ) {
			return new WP_Error(
				'blakol_cfw_form_update_failed',
				__( 'Failed to save the FORM. Please try again.', 'blakol-configurator' ),
				[ 'status' => 500 ]
			);
		}
		self::announce_form_saved( $id );
		return new WP_REST_Response( $this->detail_form( $saved ), 200 );
	}
	public function list_form_assignments( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$form = $this->forms->find( $id );
		if ( null === $form ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$rows    = $this->assignments->assignments_for_form( $id );
		$payload = array_map(
			function ( Assignment $assignment ): array {
				return [
					'id'         => (int) $assignment->id(),
					'objectType' => $assignment->object_type(),
					'objectId'   => $assignment->object_id(),
					'label'      => $this->assignment_label( $assignment ),
					'priority'   => $assignment->priority(),
					'isEnabled'  => $assignment->is_enabled(),
				];
			},
			$rows
		);
		return new WP_REST_Response( $payload, 200 );
	}
	public function get_form_conflicts( WP_REST_Request $request ) {
		$id   = (int) $request->get_param( 'id' );
		$form = $this->forms->find( $id );
		if ( null === $form ) {
			return new WP_Error(
				'blakol_cfw_form_not_found',
				__( 'FORM not found.', 'blakol-configurator' ),
				[ 'status' => 404 ]
			);
		}
		$analysis = $this->assignments->analyse_form_conflicts( $id );
		$products = [];
		foreach ( $analysis['products'] as $conflict ) {
			$matched = [];
			foreach ( $conflict['entries'] as $entry ) {
				$matched_form = $this->forms->find( (int) $entry['form_id'] );
				$matched[]    = [
					'formId'     => (int) $entry['form_id'],
					'formName'   => null !== $matched_form
						? $matched_form->name()
						/* translators: %d: FORM id */
						: sprintf( __( 'FORM #%d', 'blakol-configurator' ), (int) $entry['form_id'] ),
					'objectType' => (string) $entry['object_type'],
					'priority'   => (int) $entry['priority'],
				];
			}
			$products[] = [
				'productId'    => (int) $conflict['product_id'],
				'productName'  => $this->product_label( (int) $conflict['product_id'] ),
				'winnerFormId' => (int) $conflict['winner'],
				'matched'      => $matched,
			];
		}
		$assigned_count = (int) $analysis['assigned_product_count'];
		$wins_count     = (int) $analysis['wins_count'];
		return new WP_REST_Response(
			[
				'winsCount'            => $wins_count,
				'assignedProductCount' => $assigned_count,
				'neverWins'            => $assigned_count > 0 && 0 === $wins_count,
				'capped'               => (bool) $analysis['capped'],
				'products'             => $products,
			],
			200
		);
	}
	public function list_terms( WP_REST_Request $request ) {
		$taxonomy = (string) $request->get_param( 'taxonomy' );
		if ( ! in_array( $taxonomy, [ 'product_cat', 'product_tag' ], true ) ) {
			return new WP_Error(
				'blakol_cfw_invalid_taxonomy',
				__( 'Unknown taxonomy. Expected product_cat or product_tag.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$args = [
			'taxonomy'   => $taxonomy,
			'hide_empty' => false,
			'number'     => 200,
			'orderby'    => 'name',
			'order'      => 'ASC',
		];
		$search = trim( (string) $request->get_param( 'search' ) );
		if ( '' !== $search ) {
			$args['search'] = $search;
		}
		$terms = get_terms( $args );
		if ( is_wp_error( $terms ) || ! is_array( $terms ) ) {
			return new WP_REST_Response( [], 200 );
		}
		$payload = [];
		foreach ( $terms as $term ) {
			if ( ! $term instanceof \WP_Term ) {
				continue;
			}
			$payload[] = [
				'id'    => (int) $term->term_id,
				'name'  => $term->name,
				'count' => (int) $term->count,
			];
		}
		return new WP_REST_Response( $payload, 200 );
	}
	private function assignment_label( Assignment $assignment ): string {
		$object_id = $assignment->object_id();
		switch ( $assignment->object_type() ) {
			case Assignment::OBJECT_PRODUCT:
				$product = null === $object_id ? null : wc_get_product( $object_id );
				return $product instanceof \WC_Product
					? $product->get_name()
					/* translators: %d: product id */
					: sprintf( __( 'Product #%d (missing)', 'blakol-configurator' ), (int) $object_id );
			case Assignment::OBJECT_CATEGORY:
				return $this->term_label( $object_id, 'product_cat' );
			case Assignment::OBJECT_TAG:
				return $this->term_label( $object_id, 'product_tag' );
			case Assignment::OBJECT_ALL:
				return __( 'All products', 'blakol-configurator' );
			default:
				return __( 'Unknown target', 'blakol-configurator' );
		}
	}
	private function term_label( ?int $term_id, string $taxonomy ): string {
		if ( null === $term_id ) {
			return __( 'Unknown term', 'blakol-configurator' );
		}
		$term = get_term( $term_id, $taxonomy );
		if ( $term instanceof \WP_Term ) {
			return $term->name;
		}
		/* translators: %d: term id */
		return sprintf( __( 'Term #%d (missing)', 'blakol-configurator' ), $term_id );
	}
	private function product_label( int $product_id ): string {
		$product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
		return $product instanceof \WC_Product
			? $product->get_name()
			/* translators: %d: product id */
			: sprintf( __( 'Product #%d', 'blakol-configurator' ), $product_id );
	}
	private function detail_form( Form $form ): array {
		$summary              = $this->summarise_form( $form );
		$summary['settings']  = $form->settings();
		$summary['authorId']  = $form->author_id();
		$summary['createdAt'] = $form->created_at()->format( 'c' );
		return $summary;
	}
	private function invalid_section_parent( int $parent_id, int $form_id, string $own_type, ?int $own_id = null ): ?WP_Error {
		if ( 'section' === $own_type || ( null !== $own_id && $parent_id === $own_id ) ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_section',
				__( 'A section cannot be nested, and a field cannot be its own parent.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$parent = $this->fields->find( $parent_id );
		if ( null === $parent || $parent->form_id() !== $form_id || 'section' !== $parent->field_type() ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_section',
				__( 'The parent section is invalid.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		return null;
	}
	private function field_response( Field $field ): array {
		return [
			'id'            => (int) $field->id(),
			'formId'        => $field->form_id(),
			'parentFieldId' => $field->parent_field_id(),
			'stepId'        => $field->step_id(),
			'key'           => $field->field_key(),
			'type'          => $field->field_type(),
			'label'         => $field->label(),
			'placeholder'   => $field->placeholder(),
			'helpText'      => $field->help_text(),
			'required'      => $field->is_required(),
			'sortOrder'     => $field->sort_order(),
			'config'        => (object) $field->config(),
			'pricing'       => null === $field->pricing() ? null : (object) $field->pricing(),
			'conditions'    => null === $field->conditions() ? null : (object) $field->conditions(),
		];
	}
	private function step_response( Step $step ): array {
		return [
			'id'             => (int) $step->id(),
			'formId'         => $step->form_id(),
			'key'            => $step->step_key(),
			'title'          => $step->title(),
			'description'    => $step->description(),
			'navLabel'       => $step->nav_label(),
			'sortOrder'      => $step->sort_order(),
			'branchingRules' => null === $step->branching_rules() ? null : (object) $step->branching_rules(),
		];
	}
	private function nullable_string( $value ): ?string {
		if ( null === $value ) {
			return null;
		}
		$str = trim( (string) $value );
		return '' === $str ? null : $str;
	}
	private function sanitize_settings_html( array $settings ): array {
		if ( array_key_exists( 'cart_badge_html', $settings ) ) {
			$settings['cart_badge_html'] = is_scalar( $settings['cart_badge_html'] )
				? wp_kses_post( (string) $settings['cart_badge_html'] )
				: '';
		}
		return $settings;
	}
	private function sanitize_field_config( array $config, string $type, ?array $stored = null ): array {
		$raw = $config;
		if ( array_key_exists( 'show_in_order', $config ) ) {
			$config['show_in_order'] = (bool) $config['show_in_order'];
		}
		if ( array_key_exists( 'show_in_cart', $config ) ) {
			$config['show_in_cart'] = (bool) $config['show_in_cart'];
		}
		if ( array_key_exists( 'show_label', $config ) ) {
			$config['show_label'] = (bool) $config['show_label'];
		}
		if ( array_key_exists( 'allow_deselect', $config ) ) {
			$config['allow_deselect'] = (bool) $config['allow_deselect'];
		}
		if ( array_key_exists( 'segmented', $config ) ) {
			$config['segmented'] = (bool) $config['segmented'];
		}
		if ( 'text' === $type && array_key_exists( 'digits_only', $config ) ) {
			$config['digits_only'] = (bool) $config['digits_only'];
		}
		if ( array_key_exists( 'layout', $config ) ) {
			$layout           = is_string( $config['layout'] ) ? $config['layout'] : '';
			$config['layout'] = in_array( $layout, CheckboxGroupField::LAYOUTS, true )
				? $layout
				: 'rows';
		}
		if ( array_key_exists( 'display_format', $config ) ) {
			$fmt                      = is_string( $config['display_format'] ) ? $config['display_format'] : '';
			$config['display_format'] = in_array( $fmt, DateField::DISPLAY_FORMATS, true )
				? $fmt
				: 'site';
		}
		if ( isset( $config['options'] ) && is_array( $config['options'] ) ) {
			if ( array_key_exists( 'default', $config ) ) {
				$allowed = array();
				foreach ( $config['options'] as $row ) {
					if ( is_array( $row ) && isset( $row['value'] ) ) {
						$allowed[] = (string) $row['value'];
					} elseif ( is_scalar( $row ) ) {
						$allowed[] = (string) $row;
					}
				}
				$default = $config['default'];
				if ( is_array( $default ) ) {
					$clean = array();
					foreach ( $default as $one ) {
						if ( is_scalar( $one ) && in_array( (string) $one, $allowed, true ) ) {
							$clean[] = (string) $one;
						}
					}
					$config['default'] = array_values( array_unique( $clean ) );
				} else {
					$one               = is_scalar( $default ) ? (string) $default : '';
					$config['default'] = in_array( $one, $allowed, true ) ? $one : '';
				}
			}
		}
		if ( array_key_exists( 'upload_dir', $config ) ) {
			$config['upload_dir'] = FileUploadField::sanitize_subfolder(
				is_string( $config['upload_dir'] ) ? $config['upload_dir'] : ''
			);
		}
		$config = self::keep_extension_config( $config, $stored ?? array() );
		$filtered = apply_filters( 'blakol_cfw_rest_field_config', $config, $type, $raw );
		return is_array( $filtered ) ? $filtered : $config;
	}
	private function summarise_form( Form $form ): array {
		$form_id      = (int) $form->id();
		$fields_count = count( $this->fields->find_by_form( $form_id ) );
		return [
			'id'          => $form_id,
			'uuid'        => $form->uuid(),
			'name'        => $form->name(),
			'slug'        => $form->slug(),
			'status'      => $form->status(),
			'displayMode' => $form->display_mode(),
			'fieldsCount' => $fields_count,
			'version'     => $form->version(),
			'updatedAt'   => $form->updated_at()->format( 'c' ),
		];
	}
	private function resolve_unique_slug( string $raw_slug, string $name, ?int $exclude_id = null ): string {
		$base = '' !== $raw_slug ? sanitize_title( $raw_slug ) : sanitize_title( $name );
		if ( '' === $base ) {
			$base = 'form';
		}
		$candidate = $base;
		$suffix    = 2;
		while ( null !== $this->find_by_slug( $candidate, $exclude_id ) ) {
			$candidate = $base . '-' . $suffix;
			++$suffix;
		}
		return $candidate;
	}
	private function find_by_slug( string $slug, ?int $exclude_id = null ): ?Form {
		foreach ( $this->forms->all( [ 'limit' => 500 ] ) as $form ) {
			if ( null !== $exclude_id && (int) $form->id() === $exclude_id ) {
				continue;
			}
			if ( $form->slug() === $slug ) {
				return $form;
			}
		}
		return null;
	}
}
